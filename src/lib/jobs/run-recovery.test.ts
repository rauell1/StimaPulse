import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const mocks = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute }) }));
import { expireStalledRuns, terminateRun } from "./run-recovery";

const dialect = new PgDialect();
const org = "11111111-1111-4111-8111-111111111111";
const run = "22222222-2222-4222-8222-222222222222";
describe("calculation recovery statements", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.execute.mockResolvedValue({ rows: [{ id: run }] }); });
  it("applies the deadline independently of queue mode and skips leased jobs", async () => {
    expect(await expireStalledRuns(org)).toBe(1);
    const query = dialect.sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.sql).toContain("FOR UPDATE OF j SKIP LOCKED");
    expect(query.sql).toContain("j.lease_until<=now()");
    expect(query.params).toContain(15);
    expect(query.params).toContain(org);
    expect(query.sql).toContain("retry-requested");
  });
  it("closes a queued job, cancellation event and audit in one scoped statement", async () => {
    expect(await terminateRun(org, run, "cancelled", "fixture-user")).toBe(true);
    const query = dialect.sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.params).toContain("cancelled");
    expect(query.params).toContain("succeeded");
    expect(query.params).toContain("run.cancel");
    expect(query.sql).toContain("attempt_id=NULL");
    expect(query.sql).toContain("INSERT INTO audit_events");
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });
  it("cannot overwrite successful or already-cancelled runs", async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [] });
    expect(await terminateRun(org, run, "failed")).toBe(false);
    const query = dialect.sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.sql).toContain("r.status IN ('queued','running')");
  });
});
