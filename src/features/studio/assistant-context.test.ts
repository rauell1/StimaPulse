import { describe, expect, it } from "vitest";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { previewHeadline } from "@/features/assistant/preview-context";
import { studioAssistantPreview } from "./assistant-context";
import { LOAD_PRESETS, presetCurve } from "./load-presets";
import { runStudioSimulation, studioDraft } from "./simulation";
import type { StudioLoad, StudioSite } from "./types";

const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;
const load: StudioLoad = { presetId: "commercial", kwByHour: presetCurve(commercial, 120), growthPctPerYear: 0, designYears: 0 };
const site: StudioSite = { projectName: "Test", siteName: "Nairobi", surface: "rooftop", ring: [] };

describe("studioAssistantPreview", () => {
  const run = runStudioSimulation(studioDraft(defaultDraft(), site, load));
  const preview = studioAssistantPreview(run);

  it("reports the same sizing and money the live result shows", () => {
    expect(preview.authority).toBe("preview");
    expect(preview.pvKwp).toBeCloseTo(run.sizing.pv.actualKwp, 2);
    expect(preview.inverterKw).toBeCloseTo(run.sizing.inverter.acKw, 2);
    expect(preview.panelCount).toBe(run.sizing.pv.panelCount);
    expect(preview.currency).toBe(run.preview.financial.currency);
    expect(preview.savingsYear1Major).toBe(Math.round(run.preview.financial.savingsYear1Minor / 100));
    expect(preview.capexMajor).toBe(Math.round(run.inputs.financial.capexMinor / 100));
    expect(preview.designGrade).toBe(run.assessment.grade);
  });

  it("takes energy from the 8,760-hour year, including EV demand", () => {
    expect(preview.solarKwh).toBe(Math.round(run.annual.annual.solarKwh));
    expect(preview.demandKwh).toBe(Math.round(run.annual.annual.loadKwh + run.annual.annual.evKwh));
    expect(preview.dailyLoadKwh).toBeCloseTo(120, 0);
  });

  it("stays inside what the assistant endpoint accepts", () => {
    expect(preview.warnings.length).toBeLessThanOrEqual(20);
    for (const warning of preview.warnings) expect(warning.length).toBeLessThanOrEqual(500);
    for (const value of [preview.renewablePct, preview.selfConsumptionPct]) {
      if (value !== null) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
      }
    }
    for (const value of [preview.solarKwh, preview.demandKwh, preview.gridImportKwh, preview.curtailedKwh, preview.unservedKwh, preview.batteryKwh]) {
      expect(value).toBeGreaterThanOrEqual(0);
    }
  });

  it("describes the design in one line", () => {
    expect(previewHeadline(preview)).toContain("kWp solar");
    expect(previewHeadline({ ...preview, batteryKwh: 0 })).toContain("no battery");
  });
});
