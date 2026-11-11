import { describe, expect, it } from "vitest";
import { defaultDraft, draftToPreviewInputs, normalizePlanDraft, pvYieldPerKwp, toMinor, withMarket } from "./plan-draft";
import { previewInputsSchema } from "@/domain/schema";
import { runPreview } from "@/domain/engine";
import { MARKET_SOLAR_RESOURCE } from "@/domain/solar-resource";

describe("toMinor", () => {
  it("converts with the ISO 4217 exponent", () => {
    expect(toMinor(25.5, 2)).toBe(2550);
    expect(toMinor(1500, 0)).toBe(1500); // RWF/UGX style
  });
});

describe("draftToPreviewInputs", () => {
  it("produces contract-valid inputs from the defaults", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(() => previewInputsSchema.parse(inputs)).not.toThrow();
  });

  it("persists the exact versioned equipment and BOM selection", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    const parsed = previewInputsSchema.parse(inputs);
    const snapshot = parsed.engineeringSizing;
    expect(snapshot).toBeDefined();
    expect(snapshot?.catalogVersion).toBe(inputs.regionalDataVersions.equipmentCatalog);
    expect(snapshot?.pv.panel.id).toBeTruthy();
    expect(snapshot?.inverter.product.id).toBeTruthy();
    expect(snapshot?.bom.lineItems.length).toBeGreaterThan(10);
    expect(snapshot?.bom.subtotal).toBe(snapshot?.cost.preVat);
  });

  it("runs end-to-end through the engine", () => {
    const draft = defaultDraft();
    draft.offPeakPriceMajor = 25;
    draft.peakPriceMajor = 35;
    draft.capexMajor = 1_200_000;
    const result = runPreview(draftToPreviewInputs(draft));
    expect(result.metadata.authority).toBe("preview");
    expect(result.dispatch.loadKwhDay).toBeCloseTo(30, 6);
  });

  it("uses the market's currency and minor-unit exponent", () => {
    const draft = defaultDraft();
    draft.countryCode = "UG"; // zero-decimal currency
    draft.offPeakPriceMajor = 800;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.site.currency).toBe("UGX");
    expect(inputs.tariff.windows[0].pricePerKwhMinor).toBe(800);
  });

  it("builds a full-day flat tariff when no peak premium is set", () => {
    const draft = defaultDraft();
    draft.offPeakPriceMajor = 20;
    draft.peakPriceMajor = 0;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.tariff.windows).toHaveLength(1);
  });

  it("maps EV entries to a flexible day session and a fixed evening session", () => {
    const draft = defaultDraft();
    draft.evChargerCount = 2;
    draft.evDaytimeFlexibleKwh = 20;
    draft.evEveningKwh = 15;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.ev.sessions).toHaveLength(2);
    expect(inputs.ev.sessions[0].flexible).toBe(true);
    expect(inputs.ev.sessions[1].flexible).toBe(false);
  });

  it("never invents a tariff: default prices are zero", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.tariff.windows.every((w) => w.pricePerKwhMinor === 0)).toBe(true);
  });

  it("resolves the market seasonal profile by default", () => {
    const inputs = draftToPreviewInputs(defaultDraft()); // KE
    expect(inputs.solarResource.monthlyPeakSunHours).toEqual(
      MARKET_SOLAR_RESOURCE.KE.monthlyPeakSunHours,
    );
    expect(inputs.solarResource.month).toBe(6);
    // The preview day uses the selected month's insolation and temperature.
    expect(inputs.solarResource.peakSunHours).toBe(
      MARKET_SOLAR_RESOURCE.KE.monthlyPeakSunHours[5],
    );
    expect(inputs.solarResource.tiltDeg).toBe(MARKET_SOLAR_RESOURCE.KE.tiltDeg);
    expect(inputs.pv.snowLossMonths).toEqual([]);
    expect(inputs.pv.snowLossFrac).toBe(0);
  });

  it("selects the representative month's values for the preview day", () => {
    const draft = defaultDraft();
    draft.countryCode = "DE";
    draft.monthlyPeakSunHours = MARKET_SOLAR_RESOURCE.DE.monthlyPeakSunHours;
    draft.monthlyAmbientTempC = MARKET_SOLAR_RESOURCE.DE.monthlyAmbientTempC;
    draft.solarMonth = 12;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.solarResource.peakSunHours).toBe(
      MARKET_SOLAR_RESOURCE.DE.monthlyPeakSunHours[11],
    );
    expect(inputs.solarResource.ambientTempC).toBe(
      MARKET_SOLAR_RESOURCE.DE.monthlyAmbientTempC[11],
    );
    expect(inputs.pv.snowLossMonths).toEqual([12, 1, 2]);
    expect(inputs.pv.snowLossFrac).toBe(0.08);
  });

  it("honors a flat custom override applied to every month", () => {
    const draft = defaultDraft();
    draft.monthlyPeakSunHours = new Array(12).fill(4.2);
    draft.monthlyAmbientTempC = new Array(12).fill(22);
    draft.solarMonth = 1;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.solarResource.peakSunHours).toBe(4.2);
    expect(inputs.solarResource.monthlyPeakSunHours?.every((v) => v === 4.2)).toBe(
      true,
    );
    expect(inputs.solarResource.month).toBe(1);
  });

  it("fills legacy drafts with the market seasonal profile on normalize", () => {
    const legacy = { ...defaultDraft(), countryCode: "ES" };
    const draft = normalizePlanDraft(legacy);
    expect(draft).not.toBeNull();
    expect(draft?.monthlyPeakSunHours).toEqual(
      MARKET_SOLAR_RESOURCE.ES.monthlyPeakSunHours,
    );
    expect(draft?.monthlyAmbientTempC).toEqual(
      MARKET_SOLAR_RESOURCE.ES.monthlyAmbientTempC,
    );
  });

  it("leaves export unlimited when no cap mode is set", () => {
    const draft = defaultDraft();
    draft.exportAllowed = true;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.grid.exportAllowed).toBe(true);
    expect(inputs.grid.exportLimitKw).toBeUndefined();
  });

  it("maps a fixed-kW export cap onto the grid connection", () => {
    const draft = defaultDraft();
    draft.exportAllowed = true;
    draft.exportCapMode = "kw";
    draft.exportCapKw = 2.5;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.grid.exportLimitKw).toBe(2.5);
  });

  it("maps a %-of-PV cap against the installed capacity (Vietnam rule)", () => {
    const draft = defaultDraft();
    draft.exportAllowed = true;
    draft.exportCapMode = "pct-of-pv";
    draft.exportCapPctOfPv = 20;
    // Auto-sizing resolves pvKwp before the cap is derived.
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.grid.exportLimitKw).toBeCloseTo(
      (20 / 100) * inputs.pv.dcKwp,
      6,
    );
    expect(inputs.grid.exportLimitKw).toBeGreaterThan(0);
  });

  it("preserves a zero export cap for zero-export equipment", () => {
    const draft = defaultDraft();
    draft.exportAllowed = true;
    draft.exportCapMode = "kw";
    draft.exportCapKw = 0;
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.grid.exportLimitKw).toBe(0);
  });

  it("maps a per-kW demand charge into the tariff minor units", () => {
    const draft = defaultDraft();
    draft.demandChargePerKwMajor = 400; // KE: 400 KES/kW/month
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.tariff.demandChargePerKwMinor).toBe(40000);
  });

  it("leaves the demand charge unset when none is given", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.tariff.demandChargePerKwMinor).toBeUndefined();
  });

  it("maps the export price and settlement mode onto the tariff", () => {
    const draft = defaultDraft();
    draft.exportAllowed = true;
    draft.exportPricePerKwhMajor = 12.5;
    draft.netting = "net-metering";
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.tariff.exportPricePerKwhMinor).toBe(1250);
    expect(inputs.tariff.netting).toBe("net-metering");
  });

  it("defaults to feed-in settlement with no export price", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.tariff.exportPricePerKwhMinor).toBeNull();
    expect(inputs.tariff.netting).toBe("feed-in");
  });

  it("records the market default provenance when no source is set", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.solarResource.source).toBe("StimaPulse-solar-v2");
    expect(inputs.solarResource.datasetVersion).toBe("StimaPulse-solar-v2");
  });

  it("carries a measured source and dataset version onto the inputs", () => {
    const draft = defaultDraft();
    draft.solarSource = "NASA POWER climatology (ALLSKY_SFC_SW_DWN, T2M)";
    draft.solarDatasetVersion = "nasa-power-climatology-v1";
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.solarResource.source).toContain("NASA POWER");
    expect(inputs.solarResource.datasetVersion).toBe("nasa-power-climatology-v1");
  });

  it("leaves the inputs unshaded when no shading preset is set", () => {
    const inputs = draftToPreviewInputs(defaultDraft());
    expect(inputs.solarResource.shadeFactorByMonthHour).toBeUndefined();
  });

  it("maps a shading preset onto a 12x24 shade grid", () => {
    const draft = defaultDraft();
    draft.shadePreset = "morning";
    const inputs = draftToPreviewInputs(draft);
    const grid = inputs.solarResource.shadeFactorByMonthHour;
    expect(grid).toHaveLength(12);
    expect(grid?.[0]).toHaveLength(24);
    // Morning shading reduces the early daylight hours.
    expect(grid?.[0]?.[7]).toBeLessThan(1);
    expect(grid?.[0]?.[12]).toBe(1);
  });
});

describe("withMarket", () => {
  it("moves a new draft to the project's country with that market's sunlight profile", () => {
    const draft = { ...defaultDraft(), offPeakPriceMajor: 0, solarSource: "user-input" as const };
    const moved = withMarket(draft, "UG", 800);
    expect(moved.countryCode).toBe("UG");
    expect(moved.monthlyPeakSunHours).toEqual(MARKET_SOLAR_RESOURCE.UG!.monthlyPeakSunHours);
    expect(moved.solarSource).toBeNull();
    expect(moved.offPeakPriceMajor).toBe(800);
  });

  it("keeps an entered price and leaves same-market or unsupported moves unchanged", () => {
    const draft = { ...defaultDraft(), offPeakPriceMajor: 31 };
    expect(withMarket(draft, "UG", 800).offPeakPriceMajor).toBe(31);
    expect(withMarket(draft, draft.countryCode, 800)).toBe(draft);
    expect(withMarket(draft, "ZZ", 800)).toBe(draft);
  });
});

describe("audit corrections in the draft-to-engine path", () => {
  it("applies the battery depth of discharge once", () => {
    // Sized usable energy is nameplate x DoD (90%), so the engine must be able
    // to use all of it: reserve 0 and usable x (1 - reserve) = nameplate x 0.9.
    const inputs = draftToPreviewInputs({ ...defaultDraft(), offPeakPriceMajor: 25, backupHours: 4, essentialLoadKw: 2.5 });
    const sizing = inputs.engineeringSizing!;
    expect(sizing.battery.nameplateKwh).toBeGreaterThan(0);
    expect(inputs.battery.reserveFrac).toBe(0);
    expect(inputs.battery.usableKwh * (1 - inputs.battery.reserveFrac)).toBeCloseTo(sizing.battery.nameplateKwh * 0.9, 1);
  });

  it("converts a per-kVA demand charge to the engine's per-kW rate with the power factor", () => {
    // Kenya Power CI1: 1,100 KES per kVA. At power factor 0.9 a 1 kW peak is
    // 1/0.9 kVA, so the per-kW rate is 1,100 / 0.9 = 1,222.22 KES = 122,222 minor.
    const base = { ...defaultDraft(), offPeakPriceMajor: 25, demandChargePerKwMajor: 1100 };
    expect(draftToPreviewInputs({ ...base, demandChargeUnit: "kVA", powerFactor: 0.9 }).tariff.demandChargePerKwMinor).toBe(122_222);
    expect(draftToPreviewInputs({ ...base, demandChargeUnit: "kW" }).tariff.demandChargePerKwMinor).toBe(110_000);
  });

  it("passes the essential load to the engine for outages", () => {
    const inputs = draftToPreviewInputs({ ...defaultDraft(), offPeakPriceMajor: 25, essentialLoadKw: 2.5, outageDurationHours: 4 });
    expect(inputs.grid.outageEssentialLoadKw).toBe(2.5);
  });
});

describe("energy-based array sizing from the draft", () => {
  it("computes the yield per kWp with the engine's PV model", () => {
    // Independent model (sin² sun arc, NOCT 45, -0.29%/°C, 3% soiling, 8%
    // other losses, 3% reflection, 97% inverter) on the PVGIS Kenya profile
    // gives 4.1966 kWh/kWp/day over the year (1,532 kWh/kWp/yr) and 3.3145 in
    // July.
    const yields = pvYieldPerKwp(defaultDraft());
    expect(yields.annual).toBeCloseTo(4.1966, 3);
    expect(yields.design).toBeCloseTo(3.3145, 3);
  });

  it("sizes a grid-tied home without export to its sun-hours energy", () => {
    // 15 kWh/day residential shape: 47.449% falls in 06:00-18:00 -> 7.117 kWh.
    // 7.117 / 4.1966 = 1.696 kWp -> ceil(1696 / 620) = 3 panels = 1.86 kWp.
    // The audit's old rule built 6.2 kWp and wasted 76% of the output.
    const draft = { ...defaultDraft(), dailyLoadKwh: 15, peakLoadKw: 3, essentialLoadKw: 0, backupHours: 0, architecture: "grid-tied" as const, offPeakPriceMajor: 32 };
    const inputs = draftToPreviewInputs(draft);
    expect(inputs.engineeringSizing!.pv.panelCount).toBe(3);
    expect(inputs.pv.dcKwp).toBeCloseTo(1.86, 9);
    expect(inputs.engineeringSizing!.pv.energyBasis?.dailyKwhToSupply).toBeCloseTo(7.117, 3);
  });
});

describe("least-waste goal on the audit's grid-tied home", () => {
  it("finds a 0.860 kWp array and says the shortest string is larger", () => {
    // Independent model on the PVGIS Kenya profile: with the residential
    // shape, waste stays within 10% only up to 0.860 kWp. That is under one panel,
    // and the 5 kW inverter's 80 V minimum needs ceil(80 / 45.79) = 2 panels
    // per string, so 2 panels are built and the sizing warns.
    const draft = { ...defaultDraft(), dailyLoadKwh: 15, peakLoadKw: 3, essentialLoadKw: 0, backupHours: 0, architecture: "grid-tied" as const, offPeakPriceMajor: 32, pvSizingGoal: "least-waste" as const };
    const sizing = draftToPreviewInputs(draft).engineeringSizing!;
    expect(sizing.pv.energyBasis?.targetKwp).toBeCloseTo(0.8595, 3);
    expect(sizing.pv.panelCount).toBe(2);
    expect(sizing.warnings.some(w => /shortest string/.test(w))).toBe(true);
  });
});

describe("saved drafts with the v1 sunshine default", () => {
  it("move to the PVGIS v2 profile when the values were never edited", () => {
    const v1 = [5.32, 6.07, 5.96, 5.02, 4.32, 3.73, 3.47, 4.39, 5.2, 5.15, 4.71, 5.54];
    const upgraded = normalizePlanDraft({ ...defaultDraft(), monthlyPeakSunHours: v1, monthlyAmbientTempC: [19, 21, 21, 20, 19, 18, 17, 18, 19, 20, 19, 19] })!;
    expect(upgraded.monthlyPeakSunHours![0]).toBe(5.84);
    expect(upgraded.monthlyAmbientTempC![0]).toBe(21.4);
  });

  it("keep values the user edited", () => {
    const edited = [5.4, 6.07, 5.96, 5.02, 4.32, 3.73, 3.47, 4.39, 5.2, 5.15, 4.71, 5.54];
    expect(normalizePlanDraft({ ...defaultDraft(), monthlyPeakSunHours: edited, monthlyAmbientTempC: new Array(12).fill(20) })!.monthlyPeakSunHours).toEqual(edited);
  });

  it("warn when a market has no profile of its own", () => {
    const inputs = draftToPreviewInputs({ ...defaultDraft(), countryCode: "DZ", offPeakPriceMajor: 20 });
    expect(inputs.solarResource.source).toMatch(/Kenya reference profile/);
    expect(runPreview(inputs).warnings.some(w => w.code === "reference-solar-profile")).toBe(true);
  });
});

