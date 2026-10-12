import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ kickoff: vi.fn(), publish: vi.fn(), event: vi.fn(), mode: "qstash" }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ BACKGROUND_JOBS_MODE: mocks.mode }) }));
vi.mock("@/lib/jobs/outbox", () => ({ dispatchOutbox: mocks.publish }));
vi.mock("./run-kickoff", () => ({ scheduleAuthoritativeRunRecovery: mocks.kickoff }));
vi.mock("@/lib/observability/telemetry", () => ({ emitTelemetry: mocks.event }));
import { dispatchCalculation } from "./calculation-dispatch";
beforeEach(() => { vi.clearAllMocks(); mocks.mode = "qstash"; });
it("registers asynchronous execution in inline mode without requiring a publisher", () => {
  mocks.mode = "inline"; expect(dispatchCalculation("queued-run")).toBe("inline");
  expect(mocks.kickoff).toHaveBeenCalledWith("queued-run", undefined); expect(mocks.publish).not.toHaveBeenCalled();
});
it("registers recovery before publication and records a failed delivery for reconciliation", async () => {
  mocks.publish.mockRejectedValue(new Error("provider unavailable"));
  dispatchCalculation("queued-run"); expect(mocks.publish).not.toHaveBeenCalled();
  await mocks.kickoff.mock.calls[0][1]();
  expect(mocks.event).toHaveBeenCalledWith({ event: "jobs.dispatch_failed" });
});
