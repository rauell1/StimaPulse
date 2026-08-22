import { describe, expect, it, vi, beforeEach } from "vitest";
import * as loggerModule from "./logger";
import { emitTelemetry } from "./telemetry";

describe("business-journey telemetry", () => {
  beforeEach(() => {
    vi.spyOn(loggerModule.logger, "info").mockImplementation(() => {});
  });

  it("emits plan.save.completed with org and scenario correlation", () => {
    emitTelemetry({
      event: "plan.save.completed",
      organizationId: "org-123",
      scenarioId: "scn-456",
      isNew: true,
      assumptionVersion: 1,
    });
    expect(loggerModule.logger.info).toHaveBeenCalledWith(
      "plan.save.completed",
      expect.objectContaining({
        event: "plan.save.completed",
        organizationId: "org-123",
        scenarioId: "scn-456",
        isNew: true,
        assumptionVersion: 1,
      }),
    );
  });

  it("emits run.authoritative.requested with org, run, and mode", () => {
    emitTelemetry({
      event: "run.authoritative.requested",
      organizationId: "org-123",
      runId: "run-789",
      scenarioId: "scn-456",
      mode: "qstash" as const,
    });
    expect(loggerModule.logger.info).toHaveBeenCalledWith(
      "run.authoritative.requested",
      expect.objectContaining({
        runId: "run-789",
        mode: "qstash",
      }),
    );
  });

  it("emits run.authoritative.succeeded without personal data", () => {
    emitTelemetry({ event: "run.authoritative.succeeded", runId: "run-789" });
    const calls = (loggerModule.logger.info as ReturnType<typeof vi.fn>).mock.calls;
    const lastCall = calls[calls.length - 1];
    const [, payload] = lastCall;
    expect(payload).not.toHaveProperty("authUserId");
    expect(payload).not.toHaveProperty("email");
    expect(payload.runId).toBe("run-789");
  });

  it("emits service.external.unavailable with service and reason", () => {
    emitTelemetry({ event: "service.external.unavailable", service: "nasa-power", reason: "unreachable" });
    expect(loggerModule.logger.info).toHaveBeenCalledWith(
      "service.external.unavailable",
      expect.objectContaining({ service: "nasa-power", reason: "unreachable" }),
    );
  });

  it("does not include sensitive fields in any emitted payload", () => {
    emitTelemetry({
      event: "report.accessed",
      organizationId: "org-123",
      reportId: "rpt-111",
      runId: "run-789",
    });
    const calls = (loggerModule.logger.info as ReturnType<typeof vi.fn>).mock.calls;
    const [, payload] = calls[calls.length - 1];
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toMatch(/password/i);
    expect(serialized).not.toMatch(/token/i);
    expect(serialized).not.toMatch(/secret/i);
    expect(serialized).not.toMatch(/cookie/i);
  });
});
