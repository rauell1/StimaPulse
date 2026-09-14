import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), context: vi.fn(), actor: vi.fn(), can: vi.fn(), select: vi.fn(), insert: vi.fn(), batch: vi.fn(), limit: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/authz/policy", () => ({ can: mocks.can }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/db", () => ({ db: () => ({ select: mocks.select, insert: mocks.insert, batch: mocks.batch }) }));
import { saveWaterWorkflowRecord } from "./workflow-actions";

function form() {
  const result = new FormData();
  Object.entries({ id: "12345678-1234-4234-8234-123456789012", boreholeId: "12345678-1234-4234-8234-123456789013", kind: "camera", title: "Inspection", recordDate: "2026-09-08", data: JSON.stringify({ staticLevel: 5, probeDepth: 100, clarity: "Clear", intervals: [] }) }).forEach(([key, value]) => result.set(key, value));
  return result;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ data: { user: { id: "user-1" } } });
  mocks.context.mockResolvedValue({ organization: { id: "org-1" } });
  mocks.actor.mockResolvedValue({ id: "user-1" }); mocks.can.mockReturnValue(true);
  const query = { from: vi.fn(), innerJoin: vi.fn(), where: vi.fn(), limit: mocks.limit };
  query.from.mockReturnValue(query); query.innerJoin.mockReturnValue(query); query.where.mockReturnValue(query);
  mocks.select.mockReturnValue(query);
  mocks.insert.mockReturnValue({ values: vi.fn().mockImplementation((values) => values) });
  mocks.limit.mockResolvedValueOnce([{ id: "owned" }]).mockResolvedValueOnce([]);
  mocks.batch.mockResolvedValue([]);
});
describe("water workflow authorization and persistence", () => {
  it("does not write without a session or edit permission", async () => {
    mocks.session.mockResolvedValueOnce({ data: null });
    expect((await saveWaterWorkflowRecord({}, form())).error).toMatch(/Sign in/);
    mocks.can.mockReturnValue(false);
    expect((await saveWaterWorkflowRecord({}, form())).error).toMatch(/permission/);
    expect(mocks.select).not.toHaveBeenCalled(); expect(mocks.batch).not.toHaveBeenCalled();
  });
  it("rejects an asset outside the enabled organization ownership query", async () => {
    mocks.limit.mockReset().mockResolvedValue([]);
    expect((await saveWaterWorkflowRecord({}, form())).error).toMatch(/not found/);
    expect(mocks.batch).not.toHaveBeenCalled();
  });
  it("writes the server-derived summary and audit event together", async () => {
    expect((await saveWaterWorkflowRecord({}, form())).success).toMatch(/saved/);
    const writes = mocks.batch.mock.calls[0][0];
    expect(writes).toHaveLength(2);
    expect(writes[0].organizationId).toBe("org-1");
    expect(writes[0].createdBy).toBe("user-1");
    expect(writes[0].summary.metrics[0].value).toBe("95.00 m");
    expect(writes[1].subjectId).toBe(writes[0].id);
  });
  it("does not insert again when the same form token has already been saved", async () => {
    mocks.limit.mockReset().mockResolvedValue([{ id: "existing" }]);
    expect((await saveWaterWorkflowRecord({}, form())).success).toMatch(/already/);
    expect(mocks.batch).not.toHaveBeenCalled();
  });
  it("rejects oversized and invalid input before storage", async () => {
    const input = form(); input.set("data", "x".repeat(80_001));
    expect((await saveWaterWorkflowRecord({}, input)).error).toBeTruthy();
    input.set("data", JSON.stringify({ staticLevel: 100, probeDepth: 5, clarity: "Clear", intervals: [] }));
    expect((await saveWaterWorkflowRecord({}, input)).error).toMatch(/shallower/);
    expect(mocks.batch).not.toHaveBeenCalled();
  });
  it("does not expose provider errors or report success after failed persistence", async () => {
    mocks.batch.mockRejectedValue(new Error("private database hostname"));
    const result = await saveWaterWorkflowRecord({}, form());
    expect(result.error).toMatch(/could not be saved/);
    expect(result.error).not.toContain("hostname");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
