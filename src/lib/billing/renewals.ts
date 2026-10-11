import "server-only";
import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { configuredAdminEmails, configuredEnterpriseUserIds } from "@/lib/config/runtime";

/** One event per expiry/notice, even when many cron invocations overlap. */
export async function queuePlanRenewals() {
  if (!await customerWorkflowsAvailable()) return;
  const ids = configuredEnterpriseUserIds(); const emails = configuredAdminEmails(process.env, "");
  return db().execute(sql`INSERT INTO plan_email_outbox (organization_id,event_id,recipient,recipient_user_id,kind,payload)
    SELECT o.id,md5(o.id::text||extract(epoch FROM o.plan_expires_at)::text||notice.kind)::uuid,lower(u.email),u.id::text,notice.kind,
      jsonb_build_object('organizationName',o.name,'plan','pro','expiresAt',o.plan_expires_at)
    FROM organizations o JOIN organization_members m ON m.organization_id=o.id
    JOIN neon_auth."user" u ON u.id::text=m.auth_user_id
    CROSS JOIN LATERAL (SELECT CASE WHEN o.plan_expires_at>now() THEN 'plan-renewal' ELSE 'plan-expired' END AS kind) notice
    WHERE o.deleted_at IS NULL AND o.plan_tier IN ('pro','enterprise','premium')
      AND o.plan_expires_at BETWEEN now()-interval '7 days' AND now()+interval '7 days'
      AND m.role IN ('owner','admin') AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
      AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text)
      AND (u.id::text IN (${ids.length ? sql.join(ids.map(id => sql`${id}`),sql`,`) : sql`NULL`})
        AND lower(u.email) IN (${emails.length ? sql.join(emails.map(email => sql`${email}`),sql`,`) : sql`NULL`})) IS NOT TRUE
      AND NOT EXISTS (SELECT 1 FROM plan_email_outbox n WHERE n.event_id=md5(o.id::text||extract(epoch FROM o.plan_expires_at)::text||notice.kind)::uuid AND n.recipient=lower(u.email))
    ORDER BY o.plan_expires_at,o.id,u.id LIMIT 100
    ON CONFLICT (event_id,recipient) DO NOTHING`);
}
