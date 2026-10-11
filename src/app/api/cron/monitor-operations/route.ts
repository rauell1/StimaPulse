import { createHash, timingSafeEqual } from "node:crypto";
import { runtimeConfig } from "@/lib/config/runtime";
import { monitorOperations } from "@/lib/operations/alerts";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;
const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const secret = runtimeConfig().CRON_SECRET;
  if (!secret) return json({ error: "Monitoring is not configured." }, 503);
  const header = request.headers.get("authorization");
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (!header?.startsWith("Bearer ") || !timingSafeEqual(hash(header.slice(7)), hash(secret))) return json({ error: "Unauthorized" }, 401);
  try {
    const report = await monitorOperations({ test: new URL(request.url).searchParams.get("test") === "1" });
    // Unhealthy checks with successful notification are a completed cron run.
    // Do not make the scheduler retry the incident just because it is open.
    return json(report, report.notifications.failed ? 503 : 200);
  } catch { return json({ error: "Monitoring or email delivery is unavailable. Check Redis, Resend and server configuration." }, 503); }
}
export const POST = GET;
