import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { PlanInputError, type paymentInput } from "./input";
import { markPlanNotificationsPending } from "./work-signal";

export async function requestUpgrade(principal: { id: string; email: string }, organizationId: string, rawPlan: unknown): Promise<never> {
  void principal;
  void organizationId;
  void rawPlan;
  throw new PlanInputError("All StimaPulse workspace features are free. Paid plan requests are no longer available.");
}

export async function activatePlan(input: ReturnType<typeof paymentInput>, adminId: string) {
  if (input.planTier !== "free") throw new PlanInputError("Paid plan activations are retired. All workspace features are free.");
  const eventId = crypto.randomUUID();
  const result = await db().execute(sql`
    WITH changed AS (
      UPDATE organizations SET plan_tier='free',plan_expires_at=NULL,updated_at=now()
      WHERE id=${input.orgId}::uuid AND deleted_at IS NULL RETURNING id
    ), recorded AS (
      INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
      SELECT id,${adminId},'admin.organization.plan','organization',id,jsonb_build_object('plan','free') FROM changed
    ) SELECT id FROM changed`);
  if (!result.rows[0]) throw new PlanInputError("The organization is unavailable or suspended.");
  return eventId;
}

export async function reviewRequest(id: string, adminId: string, status: "declined" | "cancelled", organizationId?: string) {
  const eventId = crypto.randomUUID();
  const result = await db().execute(sql`
    WITH changed AS (
      UPDATE plan_upgrade_requests r SET status=${status},reviewed_by=${adminId},reviewed_at=now()
      WHERE r.id=${id}::uuid AND r.status='pending'
        AND (${organizationId ?? null}::uuid IS NULL OR r.organization_id=${organizationId ?? null}::uuid)
      RETURNING *
    ), recorded AS (
      INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
      SELECT organization_id,${adminId},${`plan.upgrade.${status}`},'plan_upgrade_request',id,'{}'::jsonb FROM changed
    ), notices AS (
      INSERT INTO plan_email_outbox (organization_id,request_id,event_id,recipient,recipient_user_id,kind,payload)
      SELECT c.organization_id,c.id,${eventId}::uuid,c.requester_email,c.requested_by,'request-declined',jsonb_build_object('organizationName',o.name,'plan',c.requested_plan)
      FROM changed c JOIN organizations o ON o.id=c.organization_id WHERE ${status === "declined"}
    ) SELECT id FROM changed`);
  if (!result.rows[0]) throw new PlanInputError("This request has already been reviewed or is unavailable.");
  if (status === "declined") await markPlanNotificationsPending();
}
