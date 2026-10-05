import { sql } from "drizzle-orm";
vi.mock("@/lib/jobs/outbox",()=>({claimJob:vi.fn(async()=>crypto.randomUUID()),finishJob:vi.fn(),jobFence:()=>sql`true`}));
import { beforeEach, expect, it, vi } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { optimizationProblemSchema } from "@/domain/optimizer";
import { snapshotOptimization } from "./optimization-snapshot";
const mocks = vi.hoisted(() => ({ status: "queued", problem: {} as unknown, compute: vi.fn<(inputs: unknown, problem: unknown) => unknown[]>(() => []), batch: vi.fn(async () => []) }));
vi.mock("@/domain/optimizer", async original => ({ ...await original<typeof import("@/domain/optimizer")>(), optimizeAnnualSystem: mocks.compute }));
vi.mock("@/db", () => ({ db: () => ({
  select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ status: mocks.status, problem: mocks.problem, organizationId: "org", requestedBy: "member" }] }) }) }),
  update: () => ({ set: () => ({ where: () => ({ returning: async () => {
    if (mocks.status !== "queued") return []; mocks.status = "running"; return [{ id: "study" }];
  } }) }) }),
  execute: async () => ({rows:[{id:"study"}]}),
  insert: () => ({ values: async () => [] }), batch: mocks.batch,
}) }));
import { processOptimizationStudy } from "./optimization-worker";
beforeEach(() => {
  mocks.status = "queued"; mocks.compute.mockClear();
  const inputs = baseFixture(); inputs.pv.dcKwp = 7;
  inputs.tariff.evidence={sourceUrl:"https://example.test/tariff",reviewedBy:"member",reviewedAt:new Date().toISOString().slice(0,10),effectiveFrom:"2026-01-01",effectiveTo:"2099-01-01"};
  const problem = optimizationProblemSchema.parse({ objective: "balanced", maximumCapexMinor: null, minimumRenewableFrac: null,
    maximumUnservedKwh: null, pvCandidatesKwp: [5], batteryCandidatesKwh: [5], inverterCandidatesKw: [5],
    cost: { pvMinorPerKwp: 100, batteryMinorPerKwh: 100, inverterMinorPerKw: 100, fixedMinor: 0 } });
  mocks.problem = snapshotOptimization(problem, inputs, { assumptionSetId: crypto.randomUUID(), costCurrency: inputs.financial.currency,
    costSource: "Fixture quote", costReviewedAt: "2026-01-01", costReviewedBy: "member" });
});
it("executes frozen inputs once despite simultaneous duplicate queue deliveries", async () => {
  const outcomes = await Promise.all([processOptimizationStudy("study"), processOptimizationStudy("study")]);
  expect(mocks.compute).toHaveBeenCalledTimes(1);
  expect(mocks.compute.mock.calls[0][0]).toMatchObject({ pv: { dcKwp: 7 } });
  expect(outcomes.map(value => value.status).sort()).toEqual(["already-terminal", "succeeded"]);
});
it("refuses legacy studies without running the optimization model", async () => {
  mocks.problem = {};
  await expect(processOptimizationStudy("study")).rejects.toThrow("snapshot");
  expect(mocks.compute).not.toHaveBeenCalled();
});
