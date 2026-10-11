import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ after: vi.fn(), worker: vi.fn(), error: vi.fn() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("./run-worker", () => ({ processAuthoritativeRun: mocks.worker }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: mocks.error } }));
import { scheduleAuthoritativeRunRecovery } from "./run-kickoff";

describe("authoritative calculation kickoff recovery", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.worker.mockResolvedValue({ status: "succeeded" }); });
  it("runs only after the response, using the existing leased worker", async () => {
    scheduleAuthoritativeRunRecovery("authorized-run");
    expect(mocks.worker).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.worker).toHaveBeenCalledExactlyOnceWith("authorized-run");
  });
  it("accepts a queue worker winning the lease without retrying or creating a new run", async () => {
    mocks.worker.mockResolvedValue({ status: "already-terminal" });
    scheduleAuthoritativeRunRecovery("authorized-run");
    await mocks.after.mock.calls[0][0]();
    expect(mocks.worker).toHaveBeenCalledTimes(1);
    expect(mocks.error).not.toHaveBeenCalled();
  });
  it("starts local execution even while publication is blocked", async () => {
    let complete!: () => void;
    const publish = vi.fn(() => new Promise<void>(resolve => { complete = resolve; }));
    scheduleAuthoritativeRunRecovery("authorized-run", publish);
    const task = mocks.after.mock.calls[0][0]();
    await vi.waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    expect(mocks.worker).toHaveBeenCalledExactlyOnceWith("authorized-run");
    complete();
    await task;
  });
  it("reports transient recovery failures without leaking input or database details", async () => {
    mocks.worker.mockRejectedValue(new Error("private database detail"));
    scheduleAuthoritativeRunRecovery("authorized-run");
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined();
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith("authoritative run recovery failed", { runId: "authorized-run" });
  });
});
