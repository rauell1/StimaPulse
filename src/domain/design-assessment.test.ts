import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { assessDesign, generatorStats, gradeFor, ratingFor } from "./design-assessment";
import { LOAD_PRESETS, presetCurve } from "@/features/studio/load-presets";
import { runStudioSimulation, studioDraft } from "@/features/studio/simulation";
import type { StudioLoad, StudioSite } from "@/features/studio/types";

const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;
const load: StudioLoad = { presetId: "commercial", kwByHour: presetCurve(commercial, 120), growthPctPerYear: 0, designYears: 0 };
const site: StudioSite = { projectName: "Test", siteName: "Nairobi", surface: "rooftop", ring: [] };
const run = (patch: Partial<ReturnType<typeof defaultDraft>> = {}) => runStudioSimulation(studioDraft({ ...defaultDraft(), offPeakPriceMajor: 28, peakPriceMajor: 32, ...patch }, site, load), DEFAULT_SIZING_CATALOG);

describe("design assessment", () => {
  it("grades on the published bands", () => {
    expect([gradeFor(90), gradeFor(70), gradeFor(55), gradeFor(54), gradeFor(39)]).toEqual(["A", "B", "C", "D", "F"]);
    expect([ratingFor(85), ratingFor(44), ratingFor(20)]).toEqual(["Excellent", "Poor", "Critical"]);
  });

  it("scores every applicable dimension from the annual run and averages them", () => {
    const result = run();
    const { assessment } = result;
    const scored = assessment.dimensions.filter(item => item.score !== null);
    expect(scored.map(item => item.id)).toEqual(["reliability", "curtailment", "renewable-fraction", "cost-efficiency", "battery-utilization"]);
    expect(assessment.score).toBe(Math.round(scored.reduce((sum, item) => sum + item.score!, 0) / scored.length));
    const renewable = assessment.dimensions.find(item => item.id === "renewable-fraction")!;
    expect(renewable.score).toBe(Math.min(100, Math.round((result.annual.annual.renewableFrac! / 0.9) * 100)));
    expect(assessment.dimensions.find(item => item.id === "generator-efficiency")!.score).toBeNull();
  });

  it("excludes cost efficiency when no tariff is set", () => {
    const result = run({ offPeakPriceMajor: 0, peakPriceMajor: 0 });
    expect(result.assessment.dimensions.find(item => item.id === "cost-efficiency")!.score).toBeNull();
  });

  it("penalizes unserved demand", () => {
    const good = run().assessment.dimensions.find(item => item.id === "reliability")!;
    const offGrid = run({ gridAvailable: false, architecture: "off-grid", backupHours: 0 }).assessment.dimensions.find(item => item.id === "reliability")!;
    expect(good.score).toBe(100);
    expect(offGrid.score!).toBeLessThan(good.score!);
  });

  it("measures generator run hours and loading", () => {
    expect(generatorStats([{ generatorKw: 0 }, { generatorKw: 5 }, { generatorKw: 10 }], 10, 8760)).toEqual({ runHours: 2, meanLoadingFrac: 0.75 });
    expect(generatorStats([{ generatorKw: 0 }], 10, 8760)).toEqual({ runHours: 0, meanLoadingFrac: null });
    const inputs = run().inputs;
    const unused = assessDesign({ inputs: { ...inputs, generator: { ratedKw: 10, litersPerKwh: 0.3, fuelCostPerLMinor: 18000, co2KgPerL: 2.68 } }, preview: run().preview, annual: run().annual, generator: { runHours: 0, meanLoadingFrac: null } });
    expect(unused.dimensions.find(item => item.id === "generator-efficiency")!.score).toBe(100);
  });
});
