import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { loadOperationsStatus } from "./jobs";
import { loadScheduledOperationsReasons } from "./status-cache";
import { alertRedis, CLAIM_ALERT, COMPLETE_ALERT, type AlertEvent } from "./alert-store";
import { sendEmail } from "@/lib/email/client";
import { renderOperationsAlert } from "@/lib/email/templates";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { serverEnv } from "@/lib/config/env";

export const OPERATIONS_ALERT_RECIPIENTS = ["info@rauell.systems", "royokola3@gmail.com"] as const;
export const OPERATIONS_GUIDANCE: Record<string, string> = {
  scanner_health_details_missing: "Scanner health details are missing. Update the local worker: use scripts/scan-worker/docker/windows.ps1 -Action Update for Docker Desktop, or rerun setup-windows.ps1 and restart the Windows task.",
  scanner_definitions_stale: "Virus definitions are stale. Run freshclam on the scanner PC and confirm its daily update task succeeds.",
  scanner_engine_unavailable: "The scanner cannot reach ClamAV. Start clamd on the scanner PC and check its local configuration.",
  scanner_offline_with_pending_files: "Files are waiting while the scanner is offline. Wake/sign in to the scanner PC and start its worker.",
  scanner_reporting_errors: "The scanner reports repeated errors. Check its local worker-errors.log and connectivity.",
  overdue_scans: "Document scans are overdue. Restore the scan worker; files remain quarantined.",
  recent_failed_scans: "Document scans failed in the past 24 hours. Review the failed documents and scanner logs.",
  interrupted_analyses: "Document analyses were interrupted. Restore the scan worker recovery tick and review retry status.",
  recent_failed_analyses: "Document analyses failed in the past 24 hours. Check AI configuration and retry eligible documents.",
  maintenance_failed: "Daily maintenance failed. Inspect its task summary and fix the failed dependency.",
  maintenance_overdue: "Daily maintenance is overdue. Check its cron-job.org schedule and authorization header.",
  job_backlog_over_5_minutes: "Background jobs have waited over five minutes. Check the one-minute reconcile-jobs schedule, QStash delivery logs and app URL.",
  expired_job_leases: "A background execution lease expired. Run reconcile-jobs and inspect repeated worker failures.",
  exhausted_jobs: "Jobs exhausted their execution retries. Fix the underlying failure before explicitly retrying an affected job.",
  dispatcher_offline: "Jobs are waiting and the dispatcher is offline. Schedule reconcile-jobs every minute in cron-job.org.",
  dispatcher_failed: "The dispatcher reports publication or reconciliation failures. Check QStash credentials, delivery settings and database access.",
  kplc_tariff_scan_failed: "The KPLC tariff scan failed. Check its cron status and source availability.",
  kplc_tariff_scan_overdue: "The KPLC tariff scan is overdue. Check its twice-monthly cron-job.org schedule.",
  operations_status_unavailable: "Health checks could not query the database. Check database connectivity, credentials and migration status.",
};

/** Called only by the authenticated scheduler, never by a page render. */
export async function monitorOperations(options: { test?: boolean } = {}) {
  const env = serverEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("Operational email is not configured.");
  const origin = publicAppOrigin();
  const redis = alertRedis();
  let reasons: string[];
  try { reasons = await loadScheduledOperationsReasons(options, loadOperationsStatus); }
  catch { reasons = ["operations_status_unavailable"]; }
  const codes = [...new Set(reasons)].sort();
  const fingerprint = options.test ? "test" : codes.length ? createHash("sha256").update(JSON.stringify(codes)).digest("hex") : "ok";
  const event: AlertEvent = { id: randomUUID(), fingerprint, checkedAt: new Date().toISOString(),
    lines: codes.map(code => OPERATIONS_GUIDANCE[code] ?? "An operational check needs attention. Review System health in the Admin hub.") };
  if (options.test) event.lines.unshift("This is a test of administrator error notifications. No jobs or files were changed.");
  if (options.test && !codes.length) event.lines.push("The monitored operational checks are currently healthy.");
  const totals = { sent: 0, suppressed: 0, failed: 0 };
  for (const to of OPERATIONS_ALERT_RECIPIENTS) {
    const key = `operations-email:${options.test ? "test:" : ""}${createHash("sha256").update(`${origin}/${to}`).digest("hex")}`;
    const token = randomUUID();
    try {
      const claimed = await redis.eval(CLAIM_ALERT, [key], [Date.now(), JSON.stringify(event), token]);
      if (!claimed) { totals.suppressed++; continue; }
      const pending = (typeof claimed === "string" ? JSON.parse(claimed) : claimed) as AlertEvent;
      try {
        const delivery = await sendEmail({ to, ...renderOperationsAlert({ ...pending, test: options.test, recovered: pending.fingerprint === "ok", baseUrl: origin }),
          idempotencyKey: `operations/${pending.id}/${createHash("sha256").update(to).digest("hex")}` });
        if (delivery.status !== "sent") throw new Error("Email was not sent.");
        const saved = await redis.eval(COMPLETE_ALERT, [key], [token, "sent", Date.now()]);
        if (saved !== 1) throw new Error("Delivery record could not be confirmed.");
        totals.sent++;
      } catch {
        // Keep the exact event and provider key for safe retry after uncertainty.
        await redis.eval(COMPLETE_ALERT, [key], [token, "failed", Date.now()]);
        totals.failed++;
      }
    } catch { totals.failed++; }
  }
  return { status: codes.length ? "attention_required" : "ok", reasons: codes, notifications: totals };
}
