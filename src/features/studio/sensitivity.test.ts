import { describe, expect, it } from "vitest";
import { runPreview } from "@/domain/engine";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft, draftToPreviewInputs } from "@/features/workspace/plan-draft";
import { costShares, runSensitivity, stepLabel, tornadoBars } from "./sensitivity";

function baseInputs(patch: Partial<ReturnType<typeof defaultDraft>> = {}) {
  return draftToPreviewInputs({ ...defaultDraft(), offPeakPriceMajor: 28, peakPriceMajor: 32, ...patch }, { catalog: DEFAULT_SIZING_CATALOG });
}

describe("economic sensitivity", () => {
  const inputs = baseInputs();
  const base = runPreview(inputs);
  const result = runSensitivity(inputs, inputs.engineeringSizing!, base.financial);
  const row = (id: string) => result.rows.find(item => item.id === id)!;

  it("attributes BOM cost to PV and storage without exceeding the whole", () => {
    const shares = costShares(inputs.engineeringSizing!);
    expect(shares.pvFrac).toBeGreaterThan(0);
    expect(shares.batteryFrac).toBeGreaterThan(0);
    expect(shares.pvFrac + shares.batteryFrac).toBeLessThan(1);
  });

  it("moves each metric in the physically expected direction", () => {
    const npv = (id: string, index: number) => row(id).cases[index].npvMinor;
    // Cases are ordered from the largest decrease to the largest increase.
    expect(npv("battery-cost", 0)).toBeGreaterThan(npv("battery-cost", 3));
    expect(npv("pv-cost", 0)).toBeGreaterThan(npv("pv-cost", 3));
    expect(npv("electricity-tariff", 3)).toBeGreaterThan(npv("electricity-tariff", 0));
    expect(npv("solar-resource", 3)).toBeGreaterThan(npv("solar-resource", 0));
    expect(npv("discount-rate", 0)).toBeGreaterThan(npv("discount-rate", 3));
    expect(row("pv-cost").cases[0].lcoeMinorPerKwh!).toBeLessThan(result.base.lcoeMinorPerKwh!);
  });

  it("never mutates the base inputs", () => {
    expect(runPreview(inputs).financial).toEqual(base.financial);
  });

  it("skips parameters that do not apply", () => {
    expect(result.rows.some(item => item.id === "diesel-price")).toBe(false);
    const generatorInputs = baseInputs({ hasGenerator: true, generatorKw: 10, fuelPricePerLMajor: 180, outageStartHour: 18, outageDurationHours: 4 });
    const withGenerator = runSensitivity(generatorInputs, generatorInputs.engineeringSizing!, runPreview(generatorInputs).financial);
    expect(withGenerator.rows.some(item => item.id === "diesel-price")).toBe(true);
  });

  it("sorts tornado bars by range and brackets the base case", () => {
    const bars = tornadoBars(result, "npv");
    for (let i = 1; i < bars.length; i++) expect(bars[i - 1].range).toBeGreaterThanOrEqual(bars[i].range);
    for (const bar of bars) {
      expect(bar.low).toBeLessThanOrEqual(result.base.npvMinor);
      expect(bar.high).toBeGreaterThanOrEqual(result.base.npvMinor);
    }
  });

  it("labels relative steps and percentage-point steps", () => {
    expect(stepLabel(0.1, "fraction")).toBe("+10%");
    expect(stepLabel(-0.015, "pp")).toBe("-1.5 pp");
  });
});
