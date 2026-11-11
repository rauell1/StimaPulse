import type { HeartbeatRow } from "@/lib/operations/heartbeat";
import { KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM } from "@/domain/tariffs";
import { KPLC_SCAN_COMPONENT, type KplcSnapshot } from "./stimatracker-parser";

const OVERDUE_MS = 18 * 86_400_000;
export function kplcStatus(heartbeat: HeartbeatRow | undefined, current: { version: number; data: KplcSnapshot } | null, configured: boolean, now = Date.now()) {
  const successfulAt = typeof heartbeat?.details.lastSuccessfulAt === "string" ? heartbeat.details.lastSuccessfulAt : null;
  const successfulTime = successfulAt ? Date.parse(successfulAt) : NaN;
  const running = heartbeat?.status === "running" && now - heartbeat.lastSeenAt.getTime() < 120_000;
  const overdue = !Number.isFinite(successfulTime) || successfulTime > now + 60_000 || now - successfulTime > OVERDUE_MS;
  const status = !configured ? "not_configured" : !heartbeat ? "never_run" : running ? "running"
    : heartbeat.status !== "ok" ? "failed" : !current ? "never_succeeded" : overdue ? "overdue" : "ok";
  return { job: "kplc-tariff-sync", status, healthy: status === "ok", configured,
    component: KPLC_SCAN_COMPONENT,
    lastAttemptAt: heartbeat?.lastSeenAt.toISOString() ?? null,
    lastSuccessfulAt: successfulAt, lastPricesChangedAt: current?.data.capturedAt ?? null,
    lastRunId: typeof heartbeat?.details.runId === "string" ? heartbeat.details.runId : null,
    lastError: typeof heartbeat?.details.lastError === "string" ? heartbeat.details.lastError : null,
    pricesChanged: heartbeat?.details.pricesChanged === true,
    version: current?.version ?? null, tariffCount: current?.data.profiles.length ?? 0,
    baseEffectiveFrom: current?.data.baseEffectiveFrom ?? null,
    surchargesEffectiveFrom: current?.data.surchargesEffectiveFrom ?? KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM,
    monthlyChargesUpdated: heartbeat?.details.monthlyChargesUpdated === true,
    schedule: "1st and 16th each month, 06:00 Africa/Nairobi", scheduler: "cron-job.org",
    scheduleVerified: false,
    message: status === "ok" ? "The latest tariff scan completed successfully."
      : status === "never_run" ? "No cron run has reached this deployment yet."
      : status === "running" ? "A tariff scan is in progress. Refresh shortly."
      : status === "overdue" ? "No successful tariff scan in the last 18 days. Check cron-job.org."
      : "The tariff scan needs attention. Current prices have not been replaced by a failed scan." };
}
