import { expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { optimizationProblemSchema } from "@/domain/optimizer";
import { snapshotOptimization, readOptimizationSnapshot } from "./optimization-snapshot";
const problem = optimizationProblemSchema.parse({ objective: "lowest-lifecycle-cost", maximumCapexMinor: null,
  minimumRenewableFrac: null, maximumUnservedKwh: null, pvCandidatesKwp: [5], batteryCandidatesKwh: [5], inverterCandidatesKw: [5],
  cost: { pvMinorPerKwp: 100, batteryMinorPerKwh: 100, inverterMinorPerKw: 100, fixedMinor: 0 } });
function snapshot() { const inputs = baseFixture(); return snapshotOptimization(problem, inputs, { assumptionSetId: crypto.randomUUID(),
  costCurrency: inputs.financial.currency, costSource: "Supplier quote 123", costReviewedAt: "2026-01-01", costReviewedBy: "reviewer" }); }
it("freezes inputs independently of subsequent scenario edits", () => {
  const stored = snapshot(); const original = structuredClone(stored); const current = baseFixture(); current.pv.dcKwp = 999;
  expect(readOptimizationSnapshot(stored)).toEqual(original); expect(stored.execution.inputs.pv.dcKwp).not.toBe(current.pv.dcKwp);
});
it("refuses legacy and tampered snapshots rather than reading mutable inputs", () => {
  expect(() => readOptimizationSnapshot(problem)).toThrow("snapshot");
  const stored = snapshot(); stored.execution.inputs.pv.dcKwp += 1; expect(() => readOptimizationSnapshot(stored)).toThrow("match");
});
it("rejects mismatched cost currency", () => {
  const stored = snapshot(); stored.execution.costCurrency = "XYZ"; expect(() => readOptimizationSnapshot(stored)).toThrow("match");
});
