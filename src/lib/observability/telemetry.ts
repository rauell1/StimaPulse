/**
 * Business-journey telemetry. Emits structured log events at key product
 * milestones using the existing JSON logger so events land in any connected
 * log aggregator without a separate SDK.
 *
 * Redaction rules: no personal data, user inputs, tokens, cookies, or
 * sensitive payloads. Only stable event names, org-safe correlation IDs,
 * result/status, and version or provenance fields.
 */

import { logger } from "./logger";

export type TelemetryEvent =
  | { event: "plan.save.completed"; organizationId: string; scenarioId: string; isNew: boolean; assumptionVersion: number }
  | { event: "run.authoritative.requested"; organizationId: string; runId: string; scenarioId: string; mode: "inline" | "qstash" }
  | { event: "run.authoritative.dispatch_failed"; organizationId: string; runId: string }
  | { event: "run.authoritative.succeeded"; runId: string }
  | { event: "run.authoritative.failed"; runId: string }
  | { event: "report.accessed"; organizationId: string; reportId: string; runId: string }
  | { event: "service.external.unavailable"; service: string; reason?: string };

export function emitTelemetry(payload: TelemetryEvent): void {
  logger.info(payload.event, payload as Record<string, unknown>);
}
