import "server-only";
import { serverEnv } from "@/lib/config/env";
import { dispatchOutbox } from "@/lib/jobs/outbox";
import { scheduleAuthoritativeRunRecovery } from "./run-kickoff";
import { emitTelemetry } from "@/lib/observability/telemetry";
/** Work starts after the response; the durable outbox/lease survives page navigation. */
export function dispatchCalculation(runId: string) {
  const mode = serverEnv().BACKGROUND_JOBS_MODE;
  scheduleAuthoritativeRunRecovery(runId, mode === "qstash" ? async () => {
    try { const result = await dispatchOutbox(); if (result.failed) emitTelemetry({ event: "jobs.dispatch_failed", failed: result.failed }); }
    catch { emitTelemetry({ event: "jobs.dispatch_failed" }); }
  } : undefined);
  return mode;
}
