"use server";
import { requireCurrentLegalAcceptance, LegalAcceptanceError } from "@/features/legal/service";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { assertPrivileged, auditPrivilegedFailure, PrivilegedAccessError } from "@/lib/privileged-access";
import { requestUpgrade, reviewRequest, activatePlan } from "@/lib/billing/service";
import { PlanInputError, paymentInput } from "@/lib/billing/input";
import { schedulePlanNotifications } from "@/lib/billing/notifications";
import { logger } from "@/lib/observability/logger";
import { quotaFailure } from "@/lib/security/reservations";
import { PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";

export type PlanActionState = { error?: string; success?: string };
function failure(error: unknown): PlanActionState {
  if (error instanceof LegalAcceptanceError) return { error: error.message };
  if (quotaFailure(error)) return { error: "You can submit up to three plan requests per day. Please wait until tomorrow." };
  if (error instanceof PlanInputError || error instanceof PrivilegedAccessError) return { error: error.message };
  if (error instanceof z.ZodError) return { error: "Check the form and try again." };
  const value = error as { code?: string; cause?: { code?: string } };
  if (value?.code === "23505" || value?.cause?.code === "23505") return { error: "That payment reference or request has already been recorded. Refresh to see its status." };
  logger.error("plan action failed");
  return { error: "The change could not be saved. Please try again." };
}
function refresh() {
  revalidatePath("/workspace/subscription");
  revalidatePath("/workspace/admin/plan-requests");
  revalidatePath("/workspace/admin/organizations");
  revalidatePath("/workspace", "layout");
}
async function requester() {
  const { data } = await auth.getSession();
  if (!data?.user?.id || !data.user.email || data.user.emailVerified !== true) throw new PlanInputError("Sign in with a verified email first.");
  const context = await getWorkspaceContext();
  if (!context?.organization) throw new PlanInputError("Choose an organization first.");
  return { principal: { id: data.user.id, email: data.user.email }, organization: context.organization };
}
export async function requestPlanAction(_previous: PlanActionState, form: FormData): Promise<PlanActionState> {
  try {
    const { principal, organization } = await requester();
    await requireCurrentLegalAcceptance(principal.id);
    await requestUpgrade(principal, organization.id, form.get("requestedPlan"));
    refresh(); schedulePlanNotifications();
    return { success: `Request saved. Pay KES ${PRO_PRICE_KES} by M-Pesa at ${PRO_CHECKOUT_URL} with your sign-in email. Your plan changes after payment is confirmed.` };
  } catch (error) { return failure(error); }
}
export async function cancelPlanRequestAction(_previous: PlanActionState, form: FormData): Promise<PlanActionState> {
  try {
    const { principal, organization } = await requester();
    const actor = await resolveActor(principal.id, organization.id);
    if (!actor || !can(actor, "organization.update", { organizationId: organization.id })) throw new PlanInputError("Only an organization owner or administrator can cancel requests.");
    await reviewRequest(z.string().uuid().parse(form.get("requestId")), principal.id, "cancelled", organization.id);
    refresh(); return { success: "Request cancelled. Your plan is unchanged." };
  } catch (error) { return failure(error); }
}
export async function confirmPlanPaymentAction(_previous: PlanActionState, form: FormData): Promise<PlanActionState> {
  try {
    const { data } = await auth.getSession();
    const session = await assertPrivileged(data, "admin.organization.plan");
    const input = paymentInput(form);
    await auditPrivilegedFailure(session, "admin.organization.plan", () => activatePlan(input, session.user.id));
    refresh(); schedulePlanNotifications();
    return { success: "Plan saved. Access is updated and the organization confirmation is queued." };
  } catch (error) { return failure(error); }
}
export async function declinePlanRequestAction(_previous: PlanActionState, form: FormData): Promise<PlanActionState> {
  try {
    const { data } = await auth.getSession();
    const session = await assertPrivileged(data, "admin.plan-request.decline");
    await auditPrivilegedFailure(session, "admin.plan-request.decline", () => reviewRequest(z.string().uuid().parse(form.get("requestId")), session.user.id, "declined"));
    refresh(); schedulePlanNotifications(); return { success: "Request declined. The requester will be notified." };
  } catch (error) { return failure(error); }
}
export async function retryPlanEmailAction(_previous: PlanActionState, form: FormData): Promise<PlanActionState> {
  try {
    const { data } = await auth.getSession();
    const session = await assertPrivileged(data, "admin.plan-email.retry");
    const id = z.string().uuid().parse(form.get("notificationId"));
    const result = await auditPrivilegedFailure(session, "admin.plan-email.retry", () => db().execute(sql`
      WITH changed AS (
        UPDATE plan_email_outbox SET id=gen_random_uuid(),status='pending',attempts=0,attempt_id=NULL,lease_until=NULL,next_attempt_at=now(),created_at=now()
        WHERE id=${id}::uuid AND status='failed' AND (lease_until IS NULL OR lease_until<=now()) RETURNING id,organization_id
      ), recorded AS (
        INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
        SELECT organization_id,${session.user.id},'admin.plan-email.retry','plan_email_outbox',id,jsonb_build_object('priorId',${id}) FROM changed
      ) SELECT id FROM changed`));
    if (!result.rows[0]) throw new PlanInputError("That notification is not waiting for manual retry. Refresh its status.");
    refresh(); schedulePlanNotifications(); return { success: "Email retry queued. Check delivery status here." };
  } catch (error) { return failure(error); }
}
