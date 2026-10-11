import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { sql, isNull } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";
import { assistantBudgetHealth } from "@/lib/ai/budget-health";
import { assistantModelName } from "@/lib/ai/nvidia";
import { LocalTime } from "@/components/local-time";
import { evaluateOperations } from "@/lib/operations/heartbeat";
import { loadOperationsStatus } from "@/lib/operations/jobs";
import { loadHeartbeats } from "@/lib/operations/heartbeat-store";

export const dynamic = "force-dynamic";

async function checkDatabase(): Promise<{ status: "ok" | "error"; latencyMs: number }> {
  const start = performance.now();
  try {
    await db().execute(sql`SELECT 1`);
    return { status: "ok", latencyMs: Math.round(performance.now() - start) };
  } catch {
    return { status: "error", latencyMs: 0 };
  }
}

export default async function HealthPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const env = serverEnv();
  
  const { status: dbStatus, latencyMs: dbLatency } = await checkDatabase();

  const checks: { name: string; status: string; details: string }[] = [];
  try {
    const [queue] = await db().select({
      pending_scans: sql<number>`count(*) filter (where scan_status in ('pending', 'scanning'))::int`,
      overdue_scans: sql<number>`count(*) filter (where scan_status in ('pending', 'scanning') and created_at < now() - interval '10 minutes')::int`,
      recent_failed_scans: sql<number>`count(*) filter (where scan_status = 'failed' and created_at > now() - interval '24 hours')::int`,
      interrupted_analyses: sql<number>`count(*) filter (where analysis_status = 'processing' and (analysis_started_at is null or analysis_started_at < now() - interval '4 minutes'))::int`,
      recent_failed_analyses: sql<number>`count(*) filter (where analysis_status = 'failed' and analysis_started_at > now() - interval '24 hours')::int`,
    }).from(uploadedAssets).where(isNull(uploadedAssets.deletedAt));
    const report = evaluateOperations(queue, await loadHeartbeats());
    const scanner = report.scanner;
    checks.push({ name: "Local scan worker", status: scanner.state === "online" && !report.reasons.some(r => r.startsWith("scanner")) ? "ok" : report.reasons.some(r => r.startsWith("scanner")) ? "error" : "warning",
      details: scanner.state === "never_reported" ? "No heartbeat received yet. Start the worker on the scanner PC."
        : `${scanner.state === "online" ? "Online" : "Offline (expected while the scanner PC is off or signed out)"}; last seen ${scanner.lastSeenAt}; ${scanner.engine ?? "engine not reported"}; definitions ${scanner.definitionsAt ?? "not reported; update the worker"}${scanner.definitionsAt && scanner.definitionsStale ? " (STALE)" : ""}${scanner.lastError ? `; last error ${scanner.lastError}` : ""}. Pending files: ${queue.pending_scans}.` });
    checks.push({ name: "Document jobs", status: report.reasons.some(r => !r.startsWith("scanner") && !r.startsWith("maintenance")) ? "warning" : "ok",
      details: `Overdue scans: ${queue.overdue_scans}; failed scans (24 h): ${queue.recent_failed_scans}; interrupted analyses: ${queue.interrupted_analyses}; failed analyses (24 h): ${queue.recent_failed_analyses}.` });
    checks.push({ name: "Daily maintenance", status: report.maintenance.state === "ok" ? "ok" : report.maintenance.state === "never_reported" ? "warning" : "error",
      details: report.maintenance.lastRunAt ? `Last run ${report.maintenance.lastRunAt}: ${report.maintenance.state}${report.maintenance.failedTasks.length ? ` (${report.maintenance.failedTasks.join(", ")})` : ""}` : "No run recorded since heartbeat tracking began." });
  } catch {
    // Keep dependency failure visible without leaking database errors.
    checks.push({ name: "Document jobs", status: "error", details: "Queue and heartbeat query unavailable. Check database connectivity and migrations." });
  }
  try {
    const jobs=await loadOperationsStatus();
    checks.push({name:"Background execution",status:jobs.status==='ok'?'ok':'error',details:`Queued: ${jobs.jobs.queued}; exhausted: ${jobs.jobs.failed}; expired leases: ${jobs.jobs.expired}; oldest queued age: ${jobs.jobs.oldest_seconds}s. ${jobs.reasons.join(', ')}`});
  } catch { checks.push({name:"Background execution",status:"error",details:"Job monitoring unavailable."}); }
  checks.push(
    { name: "Neon PostgreSQL", status: dbStatus, details: dbStatus === "ok" ? `${dbLatency}ms latency` : "Unreachable" },
    { name: "NVIDIA AI assistant", status: env.NVIDIA_DOCUMENT_API_KEY || env.NVIDIA_API_KEY ? "configured" : "error", details: env.NVIDIA_DOCUMENT_API_KEY || env.NVIDIA_API_KEY ? `Selected model: ${assistantModelName()}. Uses the ${env.NVIDIA_DOCUMENT_API_KEY ? "document" : "chat"} credential. Provider access has not been verified.` : "NOT SET - required for AI" },
    assistantBudgetHealth(),
    { name: "Resend Email", status: env.RESEND_API_KEY ? "configured" : "warning", details: env.RESEND_API_KEY ? "Configured" : "NOT SET - emails will skip" },
    { name: "Redis (Upstash)", status: env.UPSTASH_REDIS_REST_URL ? "configured" : "error", details: env.UPSTASH_REDIS_REST_URL ? "Configured" : "NOT SET - required for rate limits" },
    { name: "QStash (Jobs)", status: env.QSTASH_TOKEN ? "configured" : "warning", details: env.QSTASH_TOKEN ? "Configured" : "NOT SET - fallback to inline jobs" },
    { name: "App Base URL", status: env.APP_BASE_URL ? "ok" : "warning", details: env.APP_BASE_URL ? "Configured" : "NOT SET - email links may break" },
  );
  try {
    const result = await db().execute(sql`SELECT count(*) FILTER (WHERE status='failed')::int AS failed,
      count(*) FILTER (WHERE status IN ('pending','processing') AND created_at<now()-interval '10 minutes')::int AS overdue
      FROM plan_email_outbox`);
    const row = result.rows[0];
    const failed = Number(row?.failed ?? 0), overdue = Number(row?.overdue ?? 0);
    checks.push({ name: "Plan emails", status: failed || overdue ? "error" : "ok", details: `Failed: ${failed}; waiting over 10 minutes: ${overdue}. Check Plan Requests & Payments and the one-minute notification schedule.` });
  } catch { checks.push({ name: "Plan emails", status: "error", details: "Plan notification status is unavailable. Check the billing migration and database connectivity." }); }

  return (
    <div style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>Environment Health</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Database connectivity and configuration presence. Configured credentials do not prove service availability.</p>
        <p style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>Last checked: <LocalTime date={new Date().toISOString()} /></p>
        <p style={{ fontSize: "0.875rem", color: "var(--muted)" }}>Scheduled error alerts go to info@rauell.systems and royokola3@gmail.com. The monitor must be scheduled in cron-job.org; opening this page does not send email.</p>
        <p style={{ fontSize: "0.875rem", color: "var(--muted)" }}>Missing scanner details: update and restart the worker on the scanner PC. Waiting calculations: check the one-minute job reconciliation schedule and QStash delivery logs. Failed jobs need their underlying error fixed before retrying.</p>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1rem" }}>
        {checks.map(check => {
          const bg = check.status === "ok" ? "#dcfce7" : check.status === "configured" ? "#e0f2fe" : check.status === "warning" ? "#fef9c3" : "#fee2e2";
          const fg = check.status === "ok" ? "#166534" : check.status === "configured" ? "#075985" : check.status === "warning" ? "#854d0e" : "#991b1b";
          return (
            <div key={check.name} style={{ background: bg, color: fg, padding: "1.25rem", borderRadius: "var(--radius-lg, 12px)", border: `1px solid ${fg}40` }}>
              <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>{check.name}</div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", fontWeight: 600 }}>
                <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: fg }}></span>
                {check.status === "configured" ? "CONFIGURED (NOT VERIFIED)" : check.status.toUpperCase()}
              </div>
              <div style={{ fontSize: "0.8rem", marginTop: "0.5rem", opacity: 0.9 }}>{check.details}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
