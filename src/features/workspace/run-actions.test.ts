import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";

const mocks = vi.hoisted(() => ({ select: vi.fn(), limit: vi.fn(), batch: vi.fn(), insert: vi.fn(), values: vi.fn(), dispatch: vi.fn(), kickoff: vi.fn(), inline: vi.fn(), telemetry: vi.fn(), can: vi.fn(), expire: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: async () => ({ data: { user: { id: "user" } } }) } }));
vi.mock("./queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "org" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: async () => ({ organizationId: "org" }) }));
vi.mock("@/lib/authz/policy", () => ({ can: mocks.can }));
vi.mock("@/db", () => ({ db: () => ({ select: mocks.select, batch: mocks.batch, insert: mocks.insert }) }));
vi.mock("@/lib/jobs/outbox", () => ({ outboxInsert: () => "outbox-query", dispatchOutbox: mocks.dispatch }));
vi.mock("@/lib/jobs/run-recovery", () => ({ expireStalledRuns: mocks.expire, terminateRun: vi.fn() }));
vi.mock("@/lib/security/reservations", () => ({ reserveUsage: () => "usage-query", quotaFailure: () => false }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ BACKGROUND_JOBS_MODE: "qstash" }) }));
vi.mock("./run-worker", () => ({ processAuthoritativeRun: mocks.inline }));
vi.mock("./run-kickoff", () => ({ scheduleAuthoritativeRunRecovery: mocks.kickoff }));
vi.mock("@/domain/decision-evidence", () => ({ reviewedInputs: (inputs: unknown) => inputs }));
vi.mock("@/lib/observability/telemetry", () => ({ emitTelemetry: mocks.telemetry }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
import { requestAuthoritativeRunAction } from "./run-actions";

describe("QStash calculation request delivery recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.limit.mockReset(); mocks.can.mockReturnValue(true);
    const chain = { from: vi.fn(), innerJoin: vi.fn(), where: vi.fn(), orderBy: vi.fn(), limit: mocks.limit };
    chain.from.mockReturnValue(chain); chain.innerJoin.mockReturnValue(chain); chain.where.mockReturnValue(chain); chain.orderBy.mockReturnValue(chain);
    mocks.select.mockReturnValue(chain);
    mocks.limit.mockResolvedValueOnce([{ id: "scenario", assumptionSetId: "assumptions" }]).mockResolvedValueOnce([{ data: { previewInputs: baseFixture() } }]).mockResolvedValueOnce([]);
    mocks.insert.mockReturnValue({ values: mocks.values }); mocks.values.mockReturnValue("insert-query");
    mocks.batch.mockResolvedValue(undefined); mocks.dispatch.mockResolvedValue({ published: 1, failed: 0 });
  });
  const form = () => { const data = new FormData(); data.set("scenarioId", "scenario"); return data; };
  it.each(["published", "failed", "exception"])("schedules the authorized run after durable storage when publication is %s", async outcome => {
    if (outcome === "failed") mocks.dispatch.mockResolvedValue({ published: 0, failed: 1 });
    if (outcome === "exception") mocks.dispatch.mockRejectedValue(new Error("queue unavailable"));
    await expect(requestAuthoritativeRunAction({}, form())).rejects.toThrow("redirect:/workspace/projects/scenario?run=");
    expect(mocks.batch).toHaveBeenCalledTimes(1);
    expect(mocks.kickoff).toHaveBeenCalledTimes(1);
    expect(mocks.dispatch).not.toHaveBeenCalled();
    await mocks.kickoff.mock.calls[0][1]();
    expect(mocks.batch.mock.invocationCallOrder[0]).toBeLessThan(mocks.kickoff.mock.invocationCallOrder[0]);
    expect(mocks.kickoff.mock.invocationCallOrder[0]).toBeLessThan(mocks.dispatch.mock.invocationCallOrder[0]);
    expect(mocks.inline).not.toHaveBeenCalled();
    if (outcome !== "published") {
      expect(mocks.telemetry).toHaveBeenCalledWith(outcome === "failed"
        ? { event: "jobs.dispatch_failed", failed: 1 }
        : { event: "jobs.dispatch_failed" });
    }
  });
  it("does not calculate a different version when the assessment changed during reuse", async () => {
    const data = form(); data.set("expectedAssumptionSetId", "older-version");
    expect((await requestAuthoritativeRunAction({}, data)).error).toContain("assessment changed");
    expect(mocks.batch).not.toHaveBeenCalled(); expect(mocks.kickoff).not.toHaveBeenCalled();
  });
  it("does not schedule work if authorization or durable storage fails", async () => {
    mocks.can.mockReturnValueOnce(false);
    expect(await requestAuthoritativeRunAction({}, form())).toHaveProperty("error");
    mocks.batch.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(requestAuthoritativeRunAction({}, form())).rejects.toThrow("database unavailable");
    expect(mocks.kickoff).not.toHaveBeenCalled();
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});
