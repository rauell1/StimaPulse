import "server-only";
import { requireCurrentLegalAcceptance, currentLegalManifest, LEGAL_ACCEPTANCE_ACTION } from "@/features/legal/service";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { paidPlanSchema, PlanInputError, type paymentInput } from "./input";

export const PLAN_ADMIN_RECIPIENTS = ["info@rauell.systems", "royokola3@gmail.com"] as const;

export async function requestUpgrade(principal: { id: string; email: string }, organizationId: string, rawPlan: unknown) {
  const plan = paidPlanSchema.safeParse(rawPlan);
  if (!plan.success) throw new PlanInputError("Choose Pro.");
  const actor = await resolveActor(principal.id, organizationId);
  if (!actor || !can(actor, "organization.update", { organizationId })) throw new PlanInputError("Only an organization owner or administrator can request a plan change.");
  const legal = await requireCurrentLegalAcceptance(principal.id);
  const id = crypto.randomUUID();
  const result = await db().execute(sql`
    WITH created AS (
      INSERT INTO plan_upgrade_requests (id,organization_id,requested_by,requester_email,requested_plan)
      SELECT ${id}::uuid,o.id,${principal.id},${principal.email.toLowerCase()},${plan.data}
      FROM organizations o JOIN organization_members m ON m.organization_id=o.id
      WHERE o.id=${organizationId}::uuid AND o.deleted_at IS NULL
        AND m.auth_user_id=${principal.id} AND m.role IN ('owner','admin')
        AND NOT EXISTS (SELECT 1 FROM erasure_requests WHERE auth_user_id=${principal.id})
        AND EXISTS (SELECT 1 FROM platform_audit_events l WHERE l.auth_user_id=${principal.id}
          AND l.action=${LEGAL_ACCEPTANCE_ACTION} AND l.metadata->>'manifestHash'=${legal.hash}::text)
      ON CONFLICT (organization_id) WHERE status='pending' DO NOTHING RETURNING *
    ), recorded AS (
      INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
      SELECT organization_id,requested_by,'plan.upgrade.request','plan_upgrade_request',id,jsonb_build_object('plan',requested_plan,'legalManifestHash',${legal.hash}::text) FROM created
    ), allowance AS (
      INSERT INTO usage_counters (organization_id,resource,"window",used)
      SELECT organization_id,'plan-upgrade-request',to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD'),1 FROM created
      ON CONFLICT (organization_id,resource,"window") DO UPDATE SET used=usage_counters.used+1
        WHERE usage_counters.used<3 RETURNING organization_id
    ), notices AS (
      INSERT INTO plan_email_outbox (organization_id,request_id,event_id,recipient,kind,payload)
      SELECT c.organization_id,c.id,c.id,r.email,'upgrade-request',
        jsonb_build_object('organizationName',o.name,'plan',c.requested_plan,'requesterEmail',c.requester_email)
      FROM created c JOIN organizations o ON o.id=c.organization_id
      CROSS JOIN (VALUES (${PLAN_ADMIN_RECIPIENTS[0]}),(${PLAN_ADMIN_RECIPIENTS[1]})) r(email)
    ) SELECT id,1/CASE WHEN EXISTS (SELECT 1 FROM allowance) THEN 1 ELSE 0 END AS admitted FROM created`);
  if (!result.rows[0]) throw new PlanInputError("There is already a pending request for this organization, or its access has changed. Refresh Plan and usage.");
  return id;
}

export async function activatePlan(input: ReturnType<typeof paymentInput>, adminId: string) {
  const eventId = crypto.randomUUID();
  if (input.planTier === "free") {
    const result = await db().execute(sql`
      WITH changed AS (
        UPDATE organizations SET plan_tier='free',plan_expires_at=NULL,updated_at=now()
        WHERE id=${input.orgId}::uuid AND deleted_at IS NULL RETURNING id,name
      ), recorded AS (
        INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
        SELECT id,${adminId},'admin.organization.plan','organization',id,jsonb_build_object('plan','free') FROM changed
      ), notices AS (
        INSERT INTO plan_email_outbox (organization_id,event_id,recipient,recipient_user_id,kind,payload)
        SELECT c.id,${eventId}::uuid,lower(u.email),u.id::text,'plan-confirmed',jsonb_build_object('organizationName',c.name,'plan','free')
        FROM changed c JOIN organization_members m ON m.organization_id=c.id JOIN neon_auth."user" u ON u.id::text=m.auth_user_id
        WHERE m.role IN ('owner','admin') AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
          AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text)
        ON CONFLICT (event_id,recipient) DO NOTHING
      ) SELECT id FROM changed`);
    if (!result.rows[0]) throw new PlanInputError("The organization is unavailable or suspended.");
    return eventId;
  }
  const legal = currentLegalManifest();
  const result = await db().execute(sql`
    WITH target AS (
      SELECT id,name FROM organizations WHERE id=${input.orgId}::uuid AND deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM organization_members m JOIN platform_audit_events l ON l.auth_user_id=m.auth_user_id
          WHERE m.organization_id=organizations.id AND m.role IN ('owner','admin')
            AND l.action=${LEGAL_ACCEPTANCE_ACTION} AND l.metadata->>'manifestHash'=${legal.hash}::text
            AND l.id=(SELECT newest.id FROM platform_audit_events newest WHERE newest.auth_user_id=m.auth_user_id AND newest.action=${LEGAL_ACCEPTANCE_ACTION} ORDER BY newest.created_at DESC LIMIT 1)
            AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=m.auth_user_id)
            AND (${input.requestId === ""} OR m.auth_user_id IN
              (SELECT requested_by FROM plan_upgrade_requests WHERE id=${input.requestId || null}::uuid AND organization_id=organizations.id)))
        AND (CASE WHEN plan_tier IN ('premium','enterprise') THEN 'pro' ELSE plan_tier END<>${input.planTier}
          OR plan_expires_at IS NULL OR plan_expires_at<=now()
          OR plan_expires_at<${input.expiresAtDate?.toISOString()}::timestamptz)
      FOR UPDATE
    ), approved AS (
      UPDATE plan_upgrade_requests SET status='approved',reviewed_by=${adminId},reviewed_at=now()
      WHERE id=${input.requestId || null}::uuid AND organization_id IN (SELECT id FROM target)
        AND status='pending' AND CASE WHEN requested_plan='enterprise' THEN 'pro' ELSE requested_plan END=${input.planTier} RETURNING id
    ), receipt AS (
      INSERT INTO manual_plan_payments (id,organization_id,request_id,payment_reference,amount_minor,currency,plan_tier,expires_at,confirmed_by)
      SELECT ${eventId}::uuid,id,${input.requestId || null}::uuid,${input.paymentReference},${input.amountMinor},${input.currency},${input.planTier},${input.expiresAtDate?.toISOString()}::timestamptz,${adminId}
      FROM target WHERE ${input.requestId === ""} OR EXISTS (SELECT 1 FROM approved) RETURNING *
    ), changed AS (
      UPDATE organizations SET plan_tier=r.plan_tier,plan_expires_at=r.expires_at,updated_at=now()
      FROM receipt r WHERE organizations.id=r.organization_id RETURNING organizations.id,organizations.name
    ), recorded AS (
      INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
      SELECT organization_id,${adminId},'admin.organization.plan','manual_plan_payment',id,
        jsonb_build_object('plan',plan_tier,'paymentId',id,'expiresAt',expires_at,'legalManifestHash',${legal.hash}::text) FROM receipt
    ), recipients AS (
      SELECT DISTINCT lower(u.email) AS email,u.id::text AS user_id
      FROM changed c JOIN organization_members m ON m.organization_id=c.id JOIN neon_auth."user" u ON u.id::text=m.auth_user_id
      WHERE (m.role IN ('owner','admin') OR u.id::text IN (SELECT requested_by FROM plan_upgrade_requests WHERE id=${input.requestId || null}::uuid))
        AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true' AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text)
    ), notices AS (
      INSERT INTO plan_email_outbox (organization_id,request_id,event_id,recipient,recipient_user_id,kind,payload)
      SELECT c.id,${input.requestId || null}::uuid,r.id,u.email,u.user_id,'plan-confirmed',
        jsonb_build_object('organizationName',c.name,'plan',r.plan_tier,'expiresAt',r.expires_at)
      FROM changed c JOIN receipt r ON r.organization_id=c.id CROSS JOIN recipients u
      ON CONFLICT (event_id,recipient) DO NOTHING
    ) SELECT id FROM receipt`);
  if (!result.rows[0]) throw new PlanInputError("The request was already reviewed, does not match this plan, or the organization is unavailable. A renewal must extend the current paid expiry. The requesting owner/admin must accept the current terms before paid access is activated. Refresh before trying again.");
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
}
