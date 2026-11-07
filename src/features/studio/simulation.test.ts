import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import type { LngLat } from "./geo";
import { designLoadCurve, LOAD_PRESETS, presetCurve } from "./load-presets";
import { runStudioSimulation, siteAreaCapacity, studioDraft } from "./simulation";
import type { StudioLoad, StudioSite } from "./types";

const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;
const load: StudioLoad = { presetId: "commercial", kwByHour: presetCurve(commercial, 120), growthPctPerYear: 0, designYears: 0 };

function site(sideM: number): StudioSite {
  const lat = -1.2921, lng = 36.8219;
  const dLat = sideM / 110_574, dLng = sideM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: LngLat[] = [[lng, lat], [lng + dLng, lat], [lng + dLng, lat + dLat], [lng, lat + dLat]];
  return { projectName: "Test", siteName: "Nairobi", surface: "rooftop", ring };
}

describe("load presets", () => {
  it("keeps the requested daily energy", () => {
    for (const preset of LOAD_PRESETS) {
      expect(presetCurve(preset).reduce((a, b) => a + b, 0)).toBeCloseTo(preset.dailyKwh, 1);
    }
  });

  it("compounds demand growth over the design horizon", () => {
    const grown = designLoadCurve(new Array(24).fill(1), 10, 2);
    expect(grown[0]).toBeCloseTo(1.21, 6);
    expect(() => designLoadCurve([1, 2], 0, 0)).toThrow();
  });
});

describe("studio simulation", () => {
  it("folds the load curve and area limit into the plan draft", () => {
    const s = { ...site(8), countySlug: "nairobi" };
    const draft = studioDraft(defaultDraft(), s, load);
    expect(draft.measuredLoadKwByHour).toHaveLength(24);
    expect(draft.dailyLoadKwh).toBeCloseTo(120, 1);
    expect(draft.peakLoadKw).toBeCloseTo(Math.max(...load.kwByHour), 3);
    expect(draft.siteMaxPvKwp).toBeCloseTo(siteAreaCapacity(s, 620)!.maxKwp, 3);
    expect(draft.siteRing).toHaveLength(4);
    expect(draft.siteSurface).toBe("rooftop");
    expect(draft.countySlug).toBe("nairobi");
  });

  it("leaves capacity unconstrained without an outline", () => {
    expect(studioDraft(defaultDraft(), { ...site(8), ring: [] }, load).siteMaxPvKwp).toBeNull();
  });

  it("caps the sized array at what the outlined roof can hold", () => {
    const small = runStudioSimulation(studioDraft(defaultDraft(), site(6), load), DEFAULT_SIZING_CATALOG);
    const limit = siteAreaCapacity(site(6), 620)!.maxKwp;
    expect(small.sizing.pv.actualKwp).toBeLessThanOrEqual(limit + 1e-9);
    const open = runStudioSimulation(studioDraft(defaultDraft(), { ...site(6), ring: [] }, load), DEFAULT_SIZING_CATALOG);
    expect(open.sizing.pv.actualKwp).toBeGreaterThan(small.sizing.pv.actualKwp);
  });

  it("runs the chronological 8,760-hour engine on the sized system", () => {
    const run = runStudioSimulation(studioDraft(defaultDraft(), site(40), load), DEFAULT_SIZING_CATALOG);
    expect(run.annual.metadata.intervalCount).toBe(8760);
    expect(run.annual.months).toHaveLength(12);
    expect(run.inputs.pv.dcKwp).toBeCloseTo(run.sizing.pv.actualKwp, 6);
    expect(run.annual.annual.loadKwh).toBeCloseTo(120 * 365, -1);
    expect(run.preview.metadata.engineName).toBeTruthy();
  });

  it("schedules all of the EV depot preset's charging inside its windows", () => {
    const depot = LOAD_PRESETS.find(preset => preset.id === "ev-depot")!;
    const evLoad: StudioLoad = { presetId: "ev-depot", kwByHour: presetCurve(depot), growthPctPerYear: 0, designYears: 0 };
    const base = { ...defaultDraft(), evChargerCount: depot.ev!.chargerCount, evChargerPowerKw: depot.ev!.chargerPowerKw, evDaytimeFlexibleKwh: depot.ev!.daytimeFlexibleKwh, evEveningKwh: depot.ev!.eveningKwh };
    const run = runStudioSimulation(studioDraft(base, site(40), evLoad), DEFAULT_SIZING_CATALOG);
    expect(run.preview.dispatch.evUnservedKwhDay).toBeLessThan(1e-6);
    expect(run.sizing.evCharger?.count).toBe(depot.ev!.chargerCount);
  });

  it("rejects an empty load profile", () => {
    expect(() => studioDraft(defaultDraft(), site(10), { ...load, kwByHour: new Array(24).fill(0) })).toThrow(/demand/);
  });
});
