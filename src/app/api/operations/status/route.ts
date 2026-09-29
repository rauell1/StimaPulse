import { createHash, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { evaluateOperations, type QueueCounts } from "@/lib/operations/heartbeat";
import { loadHeartbeats } from "@/lib/operations/heartbeat-store";

export const dynamic = "force-dynamic";
export const maxDuration = 10;
const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return json({ status: "unavailable" }, 503);
  const header = request.headers.get("authorization");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!header?.startsWith("Bearer ") || !timingSafeEqual(digest(header.slice(7)), digest(secret))) return json({ error: "Unauthorized" }, 401);
  try {
    const [result, heartbeats] = await Promise.all([db().execute(sql`
      select
        count(*) filter (where a.scan_status in ('pending','scanning'))::int as pending_scans,
        count(*) filter (where a.scan_status in ('pending','scanning') and a.created_at < now() - interval '10 minutes')::int as overdue_scans,
        count(*) filter (where a.scan_status = 'failed' and a.created_at > now() - interval '24 hours')::int as recent_failed_scans,
        count(*) filter (where a.analysis_status = 'processing' and (a.analysis_started_at is null or a.analysis_started_at < now() - interval '4 minutes'))::int as interrupted_analyses,
        count(*) filter (where a.analysis_status = 'failed' and a.analysis_started_at > now() - interval '24 hours')::int as recent_failed_analyses
      from uploaded_assets a join organizations o on o.id = a.organization_id
      where a.deleted_at is null and o.deleted_at is null
    `), loadHeartbeats()]);
    const row = result.rows[0];
    if (!row) throw new Error("Missing health result");
    const counts: QueueCounts = {
      pending_scans: Number(row.pending_scans ?? 0),
      overdue_scans: Number(row.overdue_scans ?? 0),
      recent_failed_scans: Number(row.recent_failed_scans ?? 0),
      interrupted_analyses: Number(row.interrupted_analyses ?? 0),
      recent_failed_analyses: Number(row.recent_failed_analyses ?? 0),
    };
    const report = evaluateOperations(counts, heartbeats);
    return json({ ...report, counts,
      scannerAvailability: "Local worker: available only while the owner's PC is on, signed in and online. Liveness comes from worker heartbeats; an empty queue does not prove the worker is online.",
      runbook: "docs/RECOVERY_AND_OPERATIONS.md" }, report.status === "ok" ? 200 : 503);
  } catch {
    return json({ status: "unavailable", action: "Check database connectivity and deployment migrations." }, 503);
  }
}
