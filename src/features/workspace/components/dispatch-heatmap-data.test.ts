import { describe, expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { runAuthoritativeServer } from "@/domain/engine";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { buildDispatchHeatmap } from "./dispatch-heatmap-data";

describe("buildDispatchHeatmap", () => {
  it("builds a 12-month by 24-hour matrix across all supported metrics", () => {
    const inputs = baseFixture();
    const outputs = runAuthoritativeServer(inputs);
    outputs.annual = runAnnualSimulation(annualizePreviewInputs(inputs));

    for (const metric of ["solar", "import", "soc", "curtailed"] as const) {
      const matrix = buildDispatchHeatmap(inputs, outputs, metric);
      expect(matrix.months).toHaveLength(12);
      expect(matrix.hours).toHaveLength(24);
      expect(matrix.values).toHaveLength(12);
      for (const row of matrix.values) {
        expect(row).toHaveLength(24);
        for (const v of row) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
        }
      }
      expect(matrix.max).toBeGreaterThanOrEqual(matrix.min);
    }
  });
});
