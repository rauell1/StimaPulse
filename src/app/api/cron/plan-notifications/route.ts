import { queuePlanRenewals } from "@/lib/billing/renewals";
import { createHash, timingSafeEqual } from "node:crypto";
import { runtimeConfig } from "@/lib/config/runtime";
import { dispatchPlanNotifications } from "@/lib/billing/notifications";
import { finishPlanNotifications, markPlanNotificationsPending, planNotificationsDecision } from "@/lib/billing/work-signal";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = runtimeConfig().CRON_SECRET;
  if (!secret) return Response.json({ error: "Notification scheduling is not configured." }, { status: 503 });
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (!token || !timingSafeEqual(hash(token), hash(secret))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  // Answer from Redis when no outbox rows are pending and a full safety-net
  // run already completed in the current six-hour UTC slot, so Neon can suspend.
  const decision = await planNotificationsDecision();
  if (decision.skip) {
    return Response.json(
      { sent: 0, failed: 0, outstanding: 0, needsAttention: 0, skipped: true, reason: "no_pending_notifications" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    await queuePlanRenewals();
    const report = await dispatchPlanNotifications();
    const retryable = Math.max(0, (report.outstanding ?? 0) - (report.needsAttention ?? 0));
    await finishPlanNotifications(decision.token, retryable);
    return Response.json(
      { ...report, reason: decision.reason },
      { status: report.failed || report.needsAttention ? 503 : 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    await markPlanNotificationsPending();
    return Response.json({ error: "Plan email delivery is unavailable." }, { status: 503 });
  }
}
export const POST = GET;
