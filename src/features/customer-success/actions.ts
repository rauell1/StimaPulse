"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { assertPrivileged, auditPrivilegedFailure, PrivilegedAccessError } from "@/lib/privileged-access";
import { schedulePlanNotifications } from "@/lib/billing/notifications";
import { quotaFailure } from "@/lib/security/reservations";
import { logger } from "@/lib/observability/logger";
import { CustomerInputError, createSupportTicket, inviteTeammate, revokeTeamInvite, changeTeammate, acceptTeamInvite } from "./service";
import { customerWorkflowsAvailable } from "./availability";
export type CustomerState = { error?: string; success?: string };
function failure(error: unknown): CustomerState {
  if (error instanceof PrivilegedAccessError) return { error: error.message };
  if (error instanceof CustomerInputError) return { error: error.message };
  if (error instanceof z.ZodError) return { error: "Check the form fields and try again." };
  if (quotaFailure(error)) return { error: "The daily allowance for these requests has been reached. Try again tomorrow." };
  const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
  if (code === "23505") return { error: "There is already a pending invitation. Revoke or resend it first." };
  logger.error("customer workspace action failed"); return { error: "The change could not be saved. Please try again." };
}
async function requester() {
  const { data } = await auth.getSession(); const context = await getWorkspaceContext();
  if (!data?.user?.id || data.user.emailVerified !== true || !context?.organization || context.authUserId !== data.user.id) throw new CustomerInputError("Sign in with a verified account in your own organization.");
  if (!await customerWorkflowsAvailable()) throw new CustomerInputError("Team and support setup is being completed. Please contact info@rauell.systems.");
  return { userId: data.user.id, organizationId: context.organization.id };
}
function refreshTeam() { revalidatePath("/workspace/team"); revalidatePath("/workspace", "layout"); }
export async function inviteTeamAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try { const actor = await requester(); await inviteTeammate(actor.userId, actor.organizationId, form.get("email"), form.get("role")); refreshTeam(); return { success: "Invitation sent. The recipient must accept it using their verified account." }; } catch (error) { refreshTeam(); return failure(error); }
}
export async function revokeTeamAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try { const actor = await requester(); await revokeTeamInvite(actor.userId, actor.organizationId, z.uuid().parse(form.get("invitationId"))); refreshTeam(); return { success: "Invitation revoked." }; } catch (error) { return failure(error); }
}
export async function resendTeamAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try {
    const actor = await requester(); const id = z.uuid().parse(form.get("invitationId"));
    const result = await db().execute(sql`SELECT email,role FROM team_invitations WHERE id=${id}::uuid AND organization_id=${actor.organizationId}::uuid AND status='pending'`);
    const row = result.rows[0]; if (!row) throw new CustomerInputError("This invitation is no longer pending.");
    await revokeTeamInvite(actor.userId, actor.organizationId, id);
    await inviteTeammate(actor.userId, actor.organizationId, row.email, row.role);
    refreshTeam(); return { success: "A new invitation was sent. The previous link no longer works." };
  } catch (error) { refreshTeam(); return failure(error); }
}
export async function changeTeamAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try { const actor = await requester(); await changeTeammate(actor.userId, actor.organizationId, z.string().parse(form.get("userId")), form.get("role")); refreshTeam(); return { success: "Access updated. It is enforced on the next server request." }; } catch (error) { return failure(error); }
}
export async function supportAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try { const actor = await requester(); const id = await createSupportTicket(actor.userId, actor.organizationId, Object.fromEntries(form)); revalidatePath("/workspace/support"); schedulePlanNotifications(); return { success: `Request saved. Reference: ${id}. A confirmation email is queued.` }; } catch (error) { return failure(error); }
}
export async function updateSupportAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  try {
    const { data } = await auth.getSession(); const session = await assertPrivileged(data, "admin.support.update");
    const id = z.uuid().parse(form.get("ticketId")); const status = z.enum(["open","in-progress","resolved"]).parse(form.get("status"));
    const result = await auditPrivilegedFailure(session, "admin.support.update", () => db().execute(sql`WITH changed AS (UPDATE support_tickets SET status=${status},updated_at=now() WHERE id=${id}::uuid RETURNING id,organization_id),
      audit AS (INSERT INTO platform_audit_events (auth_user_id,action,metadata) SELECT ${session.user.id},'admin.support.update',jsonb_build_object('ticketId',id,'status',${status}::text) FROM changed) SELECT id FROM changed`));
    if (!result.rows.length) throw new CustomerInputError("This request is unavailable.");
    revalidatePath("/workspace/admin/support"); revalidatePath("/workspace/support"); return { success: "Request status updated." };
  } catch (error) { return failure(error); }
}
export async function acceptTeamAction(_state: CustomerState, form: FormData): Promise<CustomerState> {
  let organizationId: string;
  try { const { data } = await auth.getSession(); if (!data?.user?.id || data.user.emailVerified !== true) throw new CustomerInputError("Sign in with a verified email before accepting."); if (!await customerWorkflowsAvailable()) throw new CustomerInputError("Team setup is being completed. Please try again later."); organizationId = await acceptTeamInvite(data.user.id, z.string().parse(form.get("token"))); } catch (error) { return failure(error); }
  const jar = await cookies(); jar.set("StimaPulse-org-v2", organizationId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 31536000 });
  redirect("/workspace");
}
