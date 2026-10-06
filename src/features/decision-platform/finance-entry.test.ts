import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ country: "KE", role: "owner", values: vi.fn(), batch: vi.fn() }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ authUserId: "reviewer", displayName: "Reviewer", organization: { id: "org", role: mocks.role, planTier: "premium", planExpiresAt: null } }) }));
vi.mock("@/db", () => ({ db: () => ({
  select: () => ({ from: () => ({ innerJoin: () => ({ where: () => ({ limit: async () => [{ id: "scenario", countryCode: mocks.country }] }) }) }) }),
  insert: () => ({ values: mocks.values }), batch: mocks.batch,
}) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/decision-platform/optimization-worker", () => ({ processOptimizationStudy: vi.fn() }));
vi.mock("@/lib/jobs/outbox", () => ({ dispatchOutbox: vi.fn(), outboxInsert: vi.fn() }));
import { createFinanceCaseAction } from "./actions";

beforeEach(() => { mocks.country = "KE"; mocks.role = "owner"; mocks.values.mockReset(); mocks.batch.mockReset(); });
function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({ scenarioId: "scenario", name: "Project costs", upfrontCost: "120000.50", annualRevenue: "40000", annualOperatingCost: "1000.25", currency: "UGX" })) data.set(key, value);
  return data;
}
it("stores normal amounts in the server-owned project's currency, ignoring a forged currency", async () => {
  expect(await createFinanceCaseAction({}, form())).toEqual({});
  expect(mocks.values.mock.calls[0][0].assumptions).toMatchObject({ projectCapexMinor: 12000050, annualRevenueMinor: 4000000, annualOperatingCostMinor: 100025 });
  expect(mocks.batch).toHaveBeenCalledOnce();
});
it("keeps whole-unit currencies unscaled", async () => {
  mocks.country = "UG";
  const data = form(); data.set("upfrontCost", "120000"); data.set("annualOperatingCost", "1000");
  expect(await createFinanceCaseAction({}, data)).toEqual({});
  expect(mocks.values.mock.calls[0][0].assumptions.projectCapexMinor).toBe(120000);
});
it("rejects invalid amounts before any write", async () => {
  const data = form(); data.set("upfrontCost", "");
  expect((await createFinanceCaseAction({}, data)).fieldErrors?.upfrontCost).toContain("amount");
  expect(mocks.batch).not.toHaveBeenCalled();
});
it("retains the server permission gate", async () => {
  mocks.role = "viewer";
  expect((await createFinanceCaseAction({}, form())).error).toContain("permission");
  expect(mocks.batch).not.toHaveBeenCalled();
});
