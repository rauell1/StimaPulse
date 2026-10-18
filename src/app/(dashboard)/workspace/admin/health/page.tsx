import { legalOperatorConfiguration } from "@/features/legal/operator";
import { loadFailedJobs, type FailedJob } from "@/lib/operations/failed-jobs";
import { JobRetry } from "@/features/operations/job-retry";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { sql, isNull } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";
import { assistantBudgetHealth } from "@/lib/ai/budget-health";
import { assistantProviderHealth } from "@/lib/ai/usage-evidence";
import { assistantBindingSignature, assistantModelName } from "@/lib/ai/nvidia";
import { LocalTime } from "@/components/local-time";
import { evaluateOperations } from "@/lib/operations/heartbeat";
import { loadOperationsStatus } from "@/lib/operations/jobs";
import { checkDeliveryServices } from "@/lib/operations/service-health";
import { loadHeartbeats } from "@/lib/operations/heartbeat-store";
import { loadKplcStatus } from "@/lib/tariffs/kplc-status-store";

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

const STATUS_LABEL: Record<string, string> = { ok: "OK", configured: "Configured, not verified", warning: "Warning", error: "Not working" };
/** Display-only timestamp, e.g. "18 Oct 2026, 01:57". Stored values are unchanged. */
function when(value: string | Date | null | undefined) {
  if (!value) return "not reported";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(date) + " EAT";
}

export default async function HealthPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const env = serverEnv();
  let failedJobs: FailedJob[] = [];
  let failedJobsUnavailable = false;
  try { failedJobs = await loadFailedJobs(); } catch { failedJobsUnavailable = true; }
  
  const { status: dbStatus, latencyMs: dbLatency } = await checkDatabase();

  const checks: { name: string; status: string; details: string }[] = [];
  const legal = legalOperatorConfiguration(process.env);
  checks.push({ name: "Legal operator setup", status: legal.operator ? "ok" : "warning",
    details: legal.operator ? "Public operator details configured. Registration, document approval and regulatory compliance are not verified by this check."
      : `Operator details incomplete (${legal.missing.join(", ")}). Configure LEGAL_OPERATOR_TYPE, LEGAL_OPERATOR_NAME, LEGAL_OPERATOR_ADDRESS, LEGAL_CONTACT_EMAIL and company registration number if incorporated. Do not claim incorporation before approval.` });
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
        : `${scanner.state === "online" ? "Online" : "Offline (expected while the scanner PC is off or signed out)"}; last seen ${when(scanner.lastSeenAt)}; ${scanner.engine ?? "engine not reported"}; definitions ${scanner.definitionsAt ? when(scanner.definitionsAt) : "not reported; update the worker"}${scanner.definitionsAt && scanner.definitionsStale ? " (out of date)" : ""}${scanner.lastError ? `; last error ${scanner.lastError}` : ""}. Pending files: ${queue.pending_scans}.` });
    checks.push({ name: "Document jobs", status: report.reasons.some(r => !r.startsWith("scanner") && !r.startsWith("maintenance")) ? "warning" : "ok",
      details: `Overdue scans: ${queue.overdue_scans}; failed scans (24 h): ${queue.recent_failed_scans}; interrupted analyses: ${queue.interrupted_analyses}; failed analyses (24 h): ${queue.recent_failed_analyses}.` });
    checks.push({ name: "Daily maintenance", status: report.maintenance.state === "ok" ? "ok" : report.maintenance.state === "never_reported" ? "warning" : "error",
      details: report.maintenance.lastRunAt ? `Last run ${when(report.maintenance.lastRunAt)}: ${report.maintenance.state}${report.maintenance.failedTasks.length ? ` (${report.maintenance.failedTasks.join(", ")})` : ""}` : "No run recorded since heartbeat tracking began." });
  } catch {
    // Keep dependency failure visible without leaking database errors.
    checks.push({ name: "Document jobs", status: "error", details: "Queue and heartbeat query unavailable. Check database connectivity and migrations." });
  }
  try {
    const jobs=await loadOperationsStatus();
    checks.push({name:"Background execution",status:jobs.background.status==='ok'?'ok':'error',details:`Queued: ${jobs.jobs.queued}; failed: ${jobs.jobs.failed}; expired leases: ${jobs.jobs.expired}; oldest queued age: ${jobs.jobs.oldest_seconds}s. ${jobs.background.reasons.join(', ')}`});
  } catch { checks.push({name:"Background execution",status:"error",details:"Job monitoring unavailable."}); }
  checks.push(
    { name: "Neon PostgreSQL", status: dbStatus, details: dbStatus === "ok" ? `${dbLatency}ms latency` : "Unreachable" },
    assistantBudgetHealth(),
    ...await checkDeliveryServices(env),
    { name: "App Base URL", status: env.APP_BASE_URL ? "ok" : "warning", details: env.APP_BASE_URL ? "Configured" : "NOT SET - email links may break" },
  );
  try {
    checks.push(env.NVIDIA_DOCUMENT_API_KEY || env.NVIDIA_API_KEY
      ? assistantProviderHealth(await loadHeartbeats(), assistantBindingSignature(), assistantModelName())
      : { name: "NVIDIA AI assistant", status: "error", details: "NVIDIA credentials are not configured." });
  } catch { checks.push({ name: "NVIDIA AI assistant", status: "error", details: "Provider verification history is unavailable." }); }
  try {
    const result = await db().execute(sql`SELECT count(*) FILTER (WHERE status='failed')::int AS failed,
      count(*) FILTER (WHERE status IN ('pending','processing') AND created_at<now()-interval '10 minutes')::int AS overdue
      FROM plan_email_outbox`);
    const row = result.rows[0];
    const failed = Number(row?.failed ?? 0), overdue = Number(row?.overdue ?? 0);
    checks.push({ name: "Plan emails", status: failed || overdue ? "error" : "ok", details: `Failed: ${failed}; waiting over 10 minutes: ${overdue}. Check Plan Requests & Payments and the one-minute notification schedule.` });
  } catch { checks.push({ name: "Plan emails", status: "error", details: "Plan notification status is unavailable. Check the billing migration and database connectivity." }); }

  const priceStatus = await loadKplcStatus().catch(() => null);
  checks.push({
    name: "Electricity price updates",
    status: priceStatus?.healthy ? "ok" : "error",
    details: priceStatus
      ? `${priceStatus.message} Last attempt: ${priceStatus.lastAttemptAt ? when(priceStatus.lastAttemptAt) : "not yet"}; last success: ${priceStatus.lastSuccessfulAt ? when(priceStatus.lastSuccessfulAt) : "not yet"}; last price publication: ${priceStatus.lastPricesChangedAt ? when(priceStatus.lastPricesChangedAt) : "not yet"}.`
      : "Price check status is unavailable. Try refreshing.",
  });

  return (
    <div className="admin-page">
      <header>
        <h1>System health</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Live database, Redis and delivery-provider checks. Each card describes the capability verified; refresh to check again.</p>
        <p style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>Last checked: <LocalTime date={new Date().toISOString()} /></p>
        <details className="simple-disclosure">
        <summary>Troubleshooting</summary>
        <p style={{ fontSize: "0.875rem", color: "var(--muted)" }}>Scheduled error alerts go to the platform administrators. The monitor must be scheduled in cron-job.org; opening this page does not send email.</p>
        <p style={{ fontSize: "0.875rem", color: "var(--muted)" }}>Missing scanner details: update the Windows worker or start the Docker Desktop scanner using scripts/scan-worker/docker/windows.ps1. Keep the PC awake and Docker Desktop running. Waiting calculations: check the one-minute job reconciliation schedule and QStash delivery logs. Failed jobs need their underlying error fixed before retrying.</p>
        </details>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,260px), 1fr))", gap: "1rem" }}>
        {checks.map(check => {
          const bg = check.status === "ok" ? "var(--surface, #fff)" : check.status === "configured" ? "#e0f2fe" : check.status === "warning" ? "#fef9c3" : "#fee2e2";
          const fg = check.status === "ok" ? "#166534" : check.status === "configured" ? "#075985" : check.status === "warning" ? "#854d0e" : "#991b1b";
          return (
            <div key={check.name} style={{ background: bg, color: check.status === "ok" ? "var(--ink)" : fg, padding: "1.25rem", borderRadius: "var(--radius-lg, 12px)", border: `1px solid ${fg}40`, borderLeft: `4px solid ${fg}` }}>
              <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>{check.name}</div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", fontWeight: 600 }}>
                <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: fg }}></span>
                <span style={{ color: fg }}>{STATUS_LABEL[check.status] ?? check.status}</span>
              </div>
              <div style={{ fontSize: "0.8rem", marginTop: "0.5rem", opacity: 0.9 }}>{check.details}</div>
            </div>
          );
        })}
      </div>
      <section className="ws-card" aria-labelledby="price-updates-heading">
        <h2 id="price-updates-heading" style={{ fontSize: "1.1rem", margin: "0 0 .5rem" }}>Electricity price updates</h2>
        <p>StimaTracker is the trusted price source. Scheduled checks run through cron-job.org twice each month. Base price checks do not make older monthly adjustments current.</p>
        <details className="simple-disclosure">
          <summary>Quick cron-job.org test</summary>
          <p>Choose Test run in cron-job.org, then refresh this page. The last success should advance. The job response must be JSON with job &ldquo;kplc-tariff-sync&rdquo; and status &ldquo;ok&rdquo;, not a website page.</p>
          <p>A successful test proves the endpoint worked. Confirm the job is enabled with the correct schedule in cron-job.org.</p>
          <p><a href="/api/cron/scan-kplc-tariffs/status" target="_blank" rel="noopener noreferrer">Open read-only job status</a></p>
          {priceStatus?.lastError && <p>Check result: {priceStatus.lastError}. Current published prices are preserved.</p>}
        </details>
      </section>
      <section className="ws-card" aria-labelledby="failed-jobs-heading">
        <h2 id="failed-jobs-heading" style={{ fontSize: "1.1rem", margin: "0 0 .5rem" }}>Failed background jobs</h2>
        <p>Review the recorded failure and Vercel or QStash delivery logs before retrying. A retry requires a verified administrator who signed in within the last 30 minutes. Up to 50 recent failures are shown.</p>
        {failedJobsUnavailable ? <p role="alert">Failed-job details are unavailable. Check database connectivity.</p> : !failedJobs.length ? <p><span className="admin-status">No failed background jobs</span></p> :
          <div style={{ display: "grid", gap: "1rem" }}>{failedJobs.map(job => <article key={job.id} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "1rem", overflowWrap: "anywhere" }}>
            <h3>{job.organization} - {job.kind}</h3>
            <p>Job: {job.id}<br />Record: {job.entityId}<br />Execution attempts: {job.attempts}; delivery attempts: {job.dispatchAttempts}. Record status: {job.entityStatus ?? "missing"}.</p>
            <p>Failure: {job.failureCode ?? "No detailed failure code was saved. Inspect provider and application logs using the record ID."}</p>
            <p>Last changed: <LocalTime date={job.updatedAt} /></p>
            {job.retryable ? <JobRetry id={job.id} /> : <p>This job cannot be retried because its record is missing, completed, deleted or no longer eligible.</p>}
          </article>)}</div>}
      </section>
    </div>
  );
}
