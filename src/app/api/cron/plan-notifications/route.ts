import { queuePlanRenewals } from "@/lib/billing/renewals";
import { createHash, timingSafeEqual } from "node:crypto";
import { runtimeConfig } from "@/lib/config/runtime";
import { dispatchPlanNotifications } from "@/lib/billing/notifications";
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
  try {
    await queuePlanRenewals();
    const report = await dispatchPlanNotifications();
    return Response.json(report, { status: report.failed || report.needsAttention ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ error: "Plan email delivery is unavailable." }, { status: 503 }); }
}
export const POST = GET;
