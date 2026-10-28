import { describe, expect, it } from "vitest";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { runAuthoritativeServer } from "@/domain/engine";
import { solarProfile } from "@/domain/engine/solar";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft, draftToPreviewInputs } from "./plan-draft";
import { runEngineeringReview, scaleSolar } from "./run-engineering-review";

const inputs = draftToPreviewInputs({ ...defaultDraft(), offPeakPriceMajor: 28, peakPriceMajor: 32 }, { catalog: DEFAULT_SIZING_CATALOG });

describe("engineering review saved with a run", () => {
  it("saves a design assessment and sensitivity consistent with the run", () => {
    const preview = runAuthoritativeServer(inputs);
    const review = runEngineeringReview(inputs, preview, runAnnualSimulation(annualizePreviewInputs(inputs)));
    expect(review.designAssessment?.grade).toMatch(/^[A-F]$/);
    expect(review.sensitivity?.base.npvMinor).toBe(preview.financial.npvMinor);
    expect(review.sensitivity?.rows.map(row => row.id)).toContain("solar-resource");
  });

  it("prices the solar-resource cases on the run's own hourly solar profile", () => {
    const override = solarProfile(inputs).map(hour => ({ ...hour, acKw: hour.acKw * 0.8 }));
    const preview = runAuthoritativeServer(inputs, undefined, override);
    const review = runEngineeringReview(inputs, preview, runAnnualSimulation(annualizePreviewInputs(inputs)), override);
    const solar = review.sensitivity!.rows.find(row => row.id === "solar-resource")!;
    expect(review.sensitivity!.base.npvMinor).toBe(preview.financial.npvMinor);
    expect(solar.cases[3].npvMinor).toBeGreaterThan(solar.cases[0].npvMinor);
  });

  it("skips sensitivity without an engineering sizing snapshot instead of failing", () => {
    const bare = { ...inputs, engineeringSizing: undefined };
    const preview = runAuthoritativeServer(bare);
    const review = runEngineeringReview(bare, preview, runAnnualSimulation(annualizePreviewInputs(bare)));
    expect(review.sensitivity).toBeUndefined();
    expect(review.designAssessment).toBeDefined();
  });

  it("scales hourly solar and re-applies the inverter limit as clipping", () => {
    const scaled = scaleSolar([{ irradianceWm2: 800, acKw: 9, clippedKw: 1 }, { irradianceWm2: 200, acKw: 2, clippedKw: 0 }], 1.1, 10);
    expect(scaled[0].acKw).toBe(10);
    expect(scaled[0].irradianceWm2).toBeCloseTo(880, 9);
    expect(scaled[0].clippedKw).toBeCloseTo(1, 9);
    expect(scaled[1].acKw).toBeCloseTo(2.2, 9);
    expect(scaled[1].clippedKw).toBe(0);
  });
});
