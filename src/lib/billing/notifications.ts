import "server-only";
import { after } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sendEmail } from "@/lib/email/client";
import { renderPlanNotification, renderCustomerNotice } from "@/lib/email/templates";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { logger } from "@/lib/observability/logger";
import { finishPlanNotifications, markPlanNotificationsPending } from "./work-signal";

const payloadSchema = z.object({ organizationName: z.string().min(1).max(200), plan: z.enum(["free", "pro", "enterprise"]), supportId: z.uuid().optional(), subject: z.string().min(3).max(160).optional(), requesterEmail: z.email().optional(), expiresAt: z.string().datetime({ offset: true }).optional() });

export async function dispatchPlanNotifications() {
  // Stop pending billing and renewal emails now that every workspace is free.
  await db().execute(sql`DELETE FROM plan_email_outbox WHERE status<>'sent'
    AND kind IN ('upgrade-request','plan-confirmed','request-declined','plan-renewal','plan-expired')
    AND (lease_until IS NULL OR lease_until<=now())`);
  // Drop unsent personal notices when membership/address verification changes.
  // Previously sent records remain delivery history until account erasure.
  await db().execute(sql`DELETE FROM plan_email_outbox n WHERE n.status<>'sent' AND n.recipient_user_id IS NOT NULL
    AND (n.lease_until IS NULL OR n.lease_until<=now()) AND NOT EXISTS (
      SELECT 1 FROM neon_auth."user" u JOIN organization_members m ON m.auth_user_id=u.id::text
      WHERE u.id::text=n.recipient_user_id AND m.organization_id=n.organization_id AND lower(u.email)=n.recipient
        AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
    )`);
  // Cancel obsolete notices after renewal/downgrade, before claiming delivery.
  await db().execute(sql`DELETE FROM plan_email_outbox n USING organizations o
    WHERE n.organization_id=o.id AND n.status<>'sent' AND n.kind IN ('plan-renewal','plan-expired')
      AND (n.lease_until IS NULL OR n.lease_until<=now())
      AND (o.plan_tier NOT IN ('pro','enterprise','premium') OR o.plan_expires_at IS NULL
        OR o.plan_expires_at IS DISTINCT FROM (n.payload->>'expiresAt')::timestamptz
        OR (n.kind='plan-renewal' AND o.plan_expires_at<=now())
        OR (n.kind='plan-expired' AND o.plan_expires_at>now()))`);
  // Finite provider idempotency: stop automatic retry within Resend's 24h window.
  await db().execute(sql`UPDATE plan_email_outbox SET status='failed',lease_until=NULL,attempt_id=NULL
    WHERE status IN ('pending','processing') AND (lease_until IS NULL OR lease_until<=now())
      AND (attempts>=5 OR created_at<now()-interval '23 hours')`);
  const token = crypto.randomUUID();
  const claimed = await db().execute(sql`
    WITH due AS (SELECT n.id FROM plan_email_outbox n JOIN organizations o ON o.id=n.organization_id
      WHERE o.deleted_at IS NULL AND n.status IN ('pending','processing') AND n.attempts<5
        AND n.next_attempt_at<=now() AND (n.lease_until IS NULL OR n.lease_until<=now())
        AND n.created_at>now()-interval '23 hours'
        AND (n.recipient_user_id IS NULL OR EXISTS (SELECT 1 FROM neon_auth."user" u JOIN organization_members m ON m.auth_user_id=u.id::text
          WHERE u.id::text=n.recipient_user_id AND m.organization_id=n.organization_id AND lower(u.email)=n.recipient
            AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'))
        AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=n.recipient_user_id OR lower(e.email)=n.recipient)
      ORDER BY n.created_at,n.id LIMIT 2 FOR UPDATE OF n SKIP LOCKED)
    UPDATE plan_email_outbox n SET status='processing',attempts=attempts+1,attempt_id=${token}::uuid,lease_until=now()+interval '3 minutes'
    FROM due WHERE n.id=due.id RETURNING n.*`);
  let sent = 0;
  let failed = 0;
  await Promise.all(claimed.rows.map(async row => {
    try {
      const kind = z.enum(["upgrade-request", "plan-confirmed", "request-declined", "plan-renewal", "plan-expired", "support-request", "support-confirmed"]).parse(row.kind);
      const payload = payloadSchema.parse(row.payload);
      if ((kind === "support-request" || kind === "support-confirmed") && (!payload.supportId || !payload.subject)) throw new Error("invalid_support_notice");
      if ((kind === "plan-renewal" || kind === "plan-expired") && !payload.expiresAt) throw new Error("invalid_renewal_notice");
      const email = kind === "plan-renewal" || kind === "plan-expired" || kind === "support-request" || kind === "support-confirmed"
        ? renderCustomerNotice({ ...payload, kind, baseUrl: publicAppOrigin() })
        : renderPlanNotification({ ...payload, kind, baseUrl: publicAppOrigin() });
      const result = await sendEmail({ to: String(row.recipient), ...email, idempotencyKey: `plan-notification/${row.id}` });
      if (result.status !== "sent") throw new Error("Notification was not delivered");
      await db().execute(sql`UPDATE plan_email_outbox SET status='sent',sent_at=now(),provider_id=${result.id},lease_until=NULL,attempt_id=NULL
        WHERE id=${String(row.id)}::uuid AND attempt_id=${token}::uuid AND status='processing'`);
      sent++;
    } catch {
      failed++;
      await db().execute(sql`UPDATE plan_email_outbox SET status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,
        lease_until=NULL,attempt_id=NULL,next_attempt_at=now()+interval '5 minutes'
        WHERE id=${String(row.id)}::uuid AND attempt_id=${token}::uuid AND status='processing'`);
      logger.error("plan notification delivery failed", { notificationId: row.id });
    }
  }));
  const remaining = await db().execute(sql`SELECT count(*)::int AS pending, count(*) FILTER (WHERE status='failed')::int AS failed
    FROM plan_email_outbox WHERE status<>'sent'`);
  return { sent, failed, outstanding: Number(remaining.rows[0]?.pending ?? 0), needsAttention: Number(remaining.rows[0]?.failed ?? 0) };
}

export function schedulePlanNotifications() {
  void markPlanNotificationsPending();
  after(async () => {
    try {
      const report = await dispatchPlanNotifications();
      const retryable = Math.max(0, report.outstanding - report.needsAttention);
      await finishPlanNotifications(null, retryable);
    } catch {
      await markPlanNotificationsPending();
      logger.error("plan notification dispatch unavailable");
    }
  });
}
