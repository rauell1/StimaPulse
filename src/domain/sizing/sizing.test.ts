import { describe, expect, it } from "vitest";
import { analyzeSizingSensitivity, analyzeSizingSensitivityReport, DEFAULT_SIZING_REQUEST, energyPvTarget, expectedWastedFrac, FIXED_LOT_MIN_SCALE, FIXED_LOT_REFERENCE_AC_KW, sizeSystem } from ".";
import { DEFAULT_SIZING_CATALOG } from "./catalog";

describe("sizeSystem", () => {
  it("returns a deterministic buildable configuration", () => {
    const first = sizeSystem(DEFAULT_SIZING_REQUEST);
    const second = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(first).toEqual(second);
    expect(first.inverter.acKw).toBeGreaterThanOrEqual(
      DEFAULT_SIZING_REQUEST.peakLoadKw * 1.25,
    );
    expect(first.pv.panelCount).toBeGreaterThan(0);
    expect(first.cost.total).toBeGreaterThan(first.cost.equipment);
    expect(first.cost.currency).toBe("KES");
  });

  it("rounds PV up to a whole panel", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      targetPvKwp: 6.01,
      panelWatts: 620,
    });
    expect(result.pv.panelCount).toBe(10);
    expect(result.pv.actualKwp).toBe(6.2);
  });

  it("distinguishes battery nameplate, usable, and end-of-life energy", () => {
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(result.battery.nameplateKwh).toBeGreaterThan(result.battery.usableKwh);
    expect(result.battery.usableKwh).toBeGreaterThan(result.battery.designUsableKwh);
    expect(result.battery.backupHoursAtEndOfLife).toBeGreaterThanOrEqual(
      DEFAULT_SIZING_REQUEST.backupHours,
    );
  });

  it("removes storage for a grid-tied design", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      architecture: "grid-tied",
      essentialLoadKw: 0,
      backupHours: 0,
      phase: "3P",
    });
    expect(result.architecture).toBe("grid-tied");
    expect(result.battery.modules).toBe(0);
    expect(result.battery.usableKwh).toBe(0);
    expect(result.cables.battery).toBeNull();
  });

  it("automatically sizes a battery for hybrid architecture even with 0 backup hours", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      architecture: "hybrid",
      essentialLoadKw: 0,
      backupHours: 0,
      phase: "3P",
    });
    expect(result.architecture).toBe("hybrid");
    expect(result.battery.product).not.toBeNull();
    expect(result.battery.modules).toBeGreaterThan(0);
    expect(result.battery.usableKwh).toBeGreaterThan(0);
  });

  it("automatically upgrades grid-tied to hybrid when a battery is selected", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      architecture: "grid-tied",
      selectedBatteryId: "dyness-dl5",
      phase: "3P",
    });
    expect(result.architecture).toBe("hybrid");
    expect(result.battery.product?.id).toBe("dyness-dl5");
    expect(result.battery.modules).toBeGreaterThan(0);

    const hvResult = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      architecture: "grid-tied",
      selectedBatteryId: "dyness-stack100",
      phase: "3P",
    });
    expect(hvResult.architecture).toBe("hybrid");
    expect(hvResult.battery.product?.id).toBe("dyness-stack100");
    expect(hvResult.inverter.product.batteryClass).toBe("HV");
    expect(hvResult.battery.modules).toBeGreaterThan(0);
  });

  it("uses off-grid equipment when no grid exists", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      gridAvailable: false,
      phase: "1P",
      peakLoadKw: 4,
    });
    expect(result.architecture).toBe("off-grid");
    expect(result.inverter.product.architecture).toBe("off-grid");
  });

  it("applies cable derating before selecting a conductor", () => {
    const freeAir = sizeSystem(DEFAULT_SIZING_REQUEST);
    const hotBundled = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      installationMethod: "bundled",
      cableAmbientC: 45,
    });
    expect(hotBundled.cables.acOutput.sizeMm2).toBeGreaterThanOrEqual(
      freeAir.cables.acOutput.sizeMm2,
    );
  });

  it("reproduces the workbook's 50 kW class selection", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      peakLoadKw: 40,
      essentialLoadKw: 6.53,
      targetPvKwp: 65,
      preferredBrand: "Deye",
      phase: "3P",
    });
    expect(result.inverter.product.model).toBe("SUN-50K-SG01HP3-EU-BM4");
    expect(result.inverter.units).toBe(1);
    expect(result.pv.actualKwp).toBe(65.1);
    expect(result.pv.panelCount).toBe(105);
  });

  it("calculates accurate itemized BOM cost subtotals and CapEx VAT", () => {
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    const panelTotal = result.pv.panelCount * result.pv.panel.price;
    const inverterTotal = result.inverter.units * result.inverter.product.price;
    const batteryTotal = result.battery.product
      ? result.battery.modules * result.battery.product.price + result.battery.banks * result.battery.product.bduPrice
      : 0;
    const equipmentTotal = panelTotal + inverterTotal + batteryTotal;

    expect(equipmentTotal).toBeGreaterThan(0);
    expect(result.cost.equipment).toBe(Math.round(equipmentTotal));
    expect(result.cost.preVat).toBeGreaterThan(result.cost.equipment + result.cost.bos);
    expect(result.cost.vat).toBeGreaterThan(0);
    expect(result.cost.total).toBe(result.cost.preVat + result.cost.vat);
  });

  it("provides complete IEC cable engineering schedule results", () => {
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(result.cables.pvString.sizeMm2).toBeGreaterThan(0);
    expect(result.cables.dcMain.sizeMm2).toBeGreaterThan(0);
    expect(result.cables.acOutput.sizeMm2).toBeGreaterThan(0);
    expect(result.cables.pvString.actualDropPct).toBeLessThanOrEqual(1);
    expect(result.cables.acOutput.actualDropPct).toBeLessThanOrEqual(2.5);
    expect(result.cables.pvString.ampacityCompliant).toBe(true);
    expect(result.cables.acOutput.compliant).toBe(true);
  });

  it("returns a versioned, fully itemized BOM matching pre-VAT CapEx", () => {
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(result.bom.version).toBe(result.catalogVersion);
    expect(result.bom.source).toBe(result.catalogSource);
    expect(result.bom.lineItems.some((item) => item.category === "cable")).toBe(true);
    expect(result.bom.lineItems.some((item) => item.itemId === "dc-combiner")).toBe(true);
    expect(result.bom.lineItems.some((item) => item.itemId === "earthing")).toBe(true);
    expect(result.bom.subtotal).toBe(result.cost.preVat);
  });

  it("fails cable compliance instead of silently accepting the largest conductor", () => {
    const undersizedCatalog = {
      ...DEFAULT_SIZING_CATALOG,
      cables: [{ sizeMm2: 1.5, ampacityA: 1, millivoltsPerAmpMeter: 100, dcPricePerMeter: 1, acPricePerMeter: 1 }],
    };
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, pvStringRunM: 1_000 }, undersizedCatalog);
    expect(result.cables.pvString.compliant).toBe(false);
    expect(result.cables.pvString.ampacityCompliant).toBe(false);
    expect(result.warnings.some((warning) => warning.includes("ampacity is insufficient"))).toBe(true);
  });

  it("surfaces phase substitutions as an equipment compatibility warning", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      architecture: "grid-tied",
      phase: "1P",
      preferredBrand: "Solis",
      essentialLoadKw: 0,
      backupHours: 0,
    });
    expect(result.phase).toBe("3P");
    expect(result.warnings.some((warning) => warning.includes("electrical compatibility review"))).toBe(true);
  });
});

describe("commercial-scale battery selection", () => {
  const commercial = {
    ...DEFAULT_SIZING_REQUEST,
    gridAvailable: false,
    dailyLoadKwh: 5000,
    peakLoadKw: 500,
    essentialLoadKw: 400,
    backupHours: 6,
  };

  it("falls through to a larger product when the first HV battery is too small", () => {
    const result = sizeSystem(commercial);
    // The first HV product in catalog order cannot carry this much energy;
    // selection must keep looking rather than failing the whole run.
    const firstHv = DEFAULT_SIZING_CATALOG.batteries.find(
      (item) => item.batteryClass === "HV",
    );
    expect(result.battery.product).not.toBeNull();
    expect(result.battery.product?.id).not.toBe(firstHv?.id);
    expect(result.battery.usableKwh).toBeGreaterThanOrEqual(
      commercial.essentialLoadKw * commercial.backupHours,
    );
  });

  it("compares battery cost at every size, not only above a threshold", () => {
    // 3 kW x 4 h / (0.9 x 0.8 x sqrt(0.92)) = 17.38 kWh nameplate on an LV
    // inverter. Procurable LV candidates (modules x price):
    //   Dyness DL5 5.12 kWh: 4 x 115,263.9 = 461,055.6
    //   Maqbul 5.12 kWh: 4 x 111,800 = 447,200
    //   Maqbul 14.3 kWh: 2 x 247,000 = 494,000
    //   Jinko 4.8 kWh: 4 x 141,600 = 566,400
    // Scores add 500 per kWh above 17.38 (20.48 kWh -> +1,550; 28.6 -> +5,610),
    // so Maqbul 5.12 kWh x 4 is cheapest.
    const small = {
      ...DEFAULT_SIZING_REQUEST,
      gridAvailable: false,
      essentialLoadKw: 3,
      backupHours: 4,
    };
    const result = sizeSystem(small);
    expect(result.inverter.product.batteryClass).toBe("LV");
    expect(result.battery.product?.id).toBe("maqbul-lv-5");
    expect(result.battery.modules).toBe(4);
  });

  it("ranks a battery that cannot carry the essential load behind one that can", () => {
    // Two otherwise identical HV products; the cheaper one is limited to
    // 0.1C, so 9 modules x 14.3 kWh x 0.1 x sqrt(0.92) = 12.3 kW < 20 kW.
    const weak = { ...DEFAULT_SIZING_CATALOG.batteries.find(b => b.id === "dyness-stack280-1c")!, id: "weak-0.1c", maxContinuousC: 0.1, price: 200_000 };
    const catalog = { ...DEFAULT_SIZING_CATALOG, batteries: [weak, ...DEFAULT_SIZING_CATALOG.batteries] };
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 40, essentialLoadKw: 20, backupHours: 4 }, catalog);
    expect(result.battery.product?.id).toBe("dyness-stack280-1c");
    expect(result.battery.maxPowerKw).toBeGreaterThanOrEqual(20);
  });

  it("selects cost-effective high-capacity racks for commercial scale BESS (>100 kWh)", () => {
    const commercialBess = {
      ...DEFAULT_SIZING_REQUEST,
      gridAvailable: false,
      dailyLoadKwh: 600,
      peakLoadKw: 60,
      essentialLoadKw: 40,
      backupHours: 4,
    };
    const result = sizeSystem(commercialBess);
    expect(result.battery.product).not.toBeNull();
    // High-capacity 280Ah rack is significantly more cost-effective per kWh than stacking 30+ 5.12 kWh modules
    expect(result.battery.product?.id).toMatch(/280|stack280/);
  });

  it("never picks an indicative quote-required placeholder while a confirmed product fits", () => {
    for (const essentialLoadKw of [20, 40, 80]) {
      const result = sizeSystem({
        ...DEFAULT_SIZING_REQUEST,
        gridAvailable: false,
        dailyLoadKwh: 600,
        peakLoadKw: Math.max(60, essentialLoadKw),
        essentialLoadKw,
        backupHours: 4,
      });
      const compatible = DEFAULT_SIZING_CATALOG.batteries.filter(
        (item) => item.batteryClass === result.inverter.product.batteryClass,
      );
      const confirmedFits = compatible.some(
        (item) =>
          item.governance?.lifecycleStatus !== "quote-required" &&
          item.maxBanks * item.maxModulesPerBank * item.moduleKwh >= result.battery.nameplateKwh,
      );
      if (confirmedFits) {
        expect(result.battery.product?.governance?.lifecycleStatus).not.toBe("quote-required");
      }
    }
  });

  it("respects the inverter battery voltage window", () => {
    const result = sizeSystem(commercial);
    const inverter = result.inverter.product;
    const min = inverter.batteryVoltageMinV ?? 0;
    const max = inverter.batteryVoltageMaxV ?? Number.POSITIVE_INFINITY;
    expect(result.battery.bankVoltageV).toBeGreaterThanOrEqual(min);
    expect(result.battery.bankVoltageV).toBeLessThanOrEqual(max);
  });
});

describe("analyzeSizingSensitivityReport", () => {
  it("reports every variant as a case when all of them are buildable", () => {
    const report = analyzeSizingSensitivityReport(DEFAULT_SIZING_REQUEST);
    expect(report.cases.length).toBeGreaterThan(0);
    expect(report.excluded).toHaveLength(0);
    expect(report.cases[0]?.id).toBe("base");
  });

  it("explains a variant the catalog cannot build instead of dropping it", () => {
    const nearCeiling = {
      ...DEFAULT_SIZING_REQUEST,
      peakLoadKw: 700,
      essentialLoadKw: 420,
      dailyLoadKwh: 7000,
      backupHours: 4,
    };
    const report = analyzeSizingSensitivityReport(nearCeiling);
    const growth = report.excluded.find((item) => item.id === "load-growth");
    expect(growth).toBeDefined();
    expect(growth?.reason).toMatch(/inverter/i);
    // The buildable variants still come back.
    expect(report.cases.some((item) => item.id === "base")).toBe(true);
  });

  it("keeps the legacy array view in step with the report cases", () => {
    const request = { ...DEFAULT_SIZING_REQUEST, peakLoadKw: 700, essentialLoadKw: 420, dailyLoadKwh: 7000, backupHours: 4 };
    expect(analyzeSizingSensitivity(request)).toEqual(
      analyzeSizingSensitivityReport(request).cases,
    );
  });
});

describe("system lots scale with the site", () => {
  const line = (result: ReturnType<typeof sizeSystem>, id: string) => result.bom.lineItems.find(item => item.itemId === id)!;
  const book = DEFAULT_SIZING_CATALOG.costBook;

  it("charges a small site a smaller share of the distribution board, earthing and containment", () => {
    const small = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 3, essentialLoadKw: 3, dailyLoadKwh: 15, targetPvKwp: 4 });
    expect(small.inverter.acKw).toBeLessThan(FIXED_LOT_REFERENCE_AC_KW);
    expect(line(small, "ac-db").total).toBeLessThan(book.acDistributionBoard);
    expect(line(small, "ac-db").total).toBeGreaterThanOrEqual(book.acDistributionBoard * FIXED_LOT_MIN_SCALE);
    expect(line(small, "earthing").total).toBeLessThan(book.earthing);
    expect(line(small, "ac-db").specification).toMatch(/^Scaled to \d+%/);
  });

  it("charges a commercial site the full book price", () => {
    const large = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 40, essentialLoadKw: 20, dailyLoadKwh: 300, targetPvKwp: 60 });
    expect(large.inverter.acKw).toBeGreaterThanOrEqual(FIXED_LOT_REFERENCE_AC_KW);
    expect(line(large, "ac-db").total).toBe(book.acDistributionBoard);
    expect(line(large, "containment").total).toBe(book.containment);
  });

  it("leaves out the DC combiner when the strings fit the inverter inputs", () => {
    const small = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 3, essentialLoadKw: 3, dailyLoadKwh: 15, targetPvKwp: 4 });
    // Lines that cost nothing are left off the quotation.
    const combiner = small.bom.lineItems.find(item => item.itemId === "dc-combiner");
    expect(small.pv.stringCount).toBeLessThanOrEqual(small.inverter.units * 2);
    expect(combiner?.total ?? 0).toBe(0);
  });

  it("flags an installed panel count override that exceeds the outlined site area limit instead of clipping it", () => {
    const panel = DEFAULT_SIZING_CATALOG.panels[0]!;
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      siteMaxPvKwp: 5,
      selectedPanelId: panel.id,
      installedPanelCount: 20,
    });
    expect(result.pv.panelCount).toBe(20);
    expect(result.equipmentCompatibility?.some(c => c.status === "fail" && /site area limit/i.test(c.message))).toBe(true);
  });

  it("selects lowest price-per-watt panel when no target wattage is provided", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      panelWatts: 0,
    });
    expect(result.pv.panel.id).toBe("jinko-580");
  });

  it("sizes inverter AC capacity to accommodate large PV arrays without throttling", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      peakLoadKw: 5,
      targetPvKwp: 80,
      dcAcRatio: 1.25,
      phase: "3P",
    });
    expect(result.inverter.acKw).toBeGreaterThanOrEqual(80 / 1.25);
    expect(result.pv.actualKwp).toBeGreaterThanOrEqual(75);
  });

  it("prioritizes user preferred brand when sizing battery storage", () => {
    const result = sizeSystem({
      ...DEFAULT_SIZING_REQUEST,
      preferredBrand: "Maqbul",
      phase: "1P",
      essentialLoadKw: 3,
      backupHours: 3,
    });
    if (result.battery.product) {
      expect(result.battery.product.brand).toBe("Maqbul");
    }
  });
});

describe("cable reference data", () => {
  it("prices thicker copper cable no lower than thinner cable", () => {
    // Copper content rises with cross-section, so price per metre must not
    // fall as size rises. The source's 35 mm² figure (1,508) broke this.
    const cables = DEFAULT_SIZING_CATALOG.cables;
    for (let i = 1; i < cables.length; i++) {
      expect(cables[i].dcPricePerMeter).toBeGreaterThanOrEqual(cables[i - 1].dcPricePerMeter);
    }
    // 35 mm² interpolated by cross-section: 754 + (977 - 754) x 10/25 = 843.
    expect(cables.find(c => c.sizeMm2 === 35)?.dcPricePerMeter).toBe(843);
  });
});

describe("array sized from daily energy", () => {
  // Flat 1 kW load: 24 kWh/day, of which 12 kWh fall in the 06:00-18:00 sun
  // hours. Annual yield 4 kWh/kWp/day, least sunny month 3 kWh/kWp/day.
  const base = {
    ...DEFAULT_SIZING_REQUEST,
    dailyLoadKwh: 24,
    peakLoadKw: 2,
    essentialLoadKw: 0,
    backupHours: 0,
    loadKwByHour: new Array(24).fill(1),
    specificYieldKwhPerKwpDay: 4,
    designSpecificYieldKwhPerKwpDay: 3,
  };

  it("grid, no export, no battery: daytime energy only (12 / 4 = 3 kWp)", () => {
    expect(energyPvTarget(base, "grid-tied", 0, 0.92)?.targetKwp).toBeCloseTo(3, 9);
  });
  it("grid, no export, with storage: daytime plus what the battery carries (12 + 5 / 0.92) / 4 = 4.3587 kWp", () => {
    expect(energyPvTarget(base, "hybrid", 5, 0.92)?.targetKwp).toBeCloseTo((12 + 5 / 0.92) / 4, 9);
  });
  it("grid with export: all daily energy (24 / 4 = 6 kWp)", () => {
    expect(energyPvTarget({ ...base, exportAllowed: true }, "grid-tied", 0, 0.92)?.targetKwp).toBeCloseTo(6, 9);
  });
  it("off-grid: all energy, night through the battery, worst month ((12 + 12 / 0.92) / 3 = 8.3478 kWp)", () => {
    expect(energyPvTarget(base, "off-grid", 50, 0.92)?.targetKwp).toBeCloseTo((12 + 12 / 0.92) / 3, 9);
  });
  it("EV energy counts in its own window (day 12 + 6, night 12 + 4; export: 34 / 4 = 8.5 kWp)", () => {
    expect(energyPvTarget({ ...base, exportAllowed: true, evDaytimeKwh: 6, evNightKwh: 4 }, "grid-tied", 0, 0.92)?.targetKwp).toBeCloseTo(8.5, 9);
  });
  it("no yield supplied: no energy target, and the sizing says so", () => {
    expect(energyPvTarget({ ...base, specificYieldKwhPerKwpDay: undefined }, "grid-tied", 0, 0.92)).toBeNull();
    const legacy = sizeSystem({ ...base, specificYieldKwhPerKwpDay: undefined });
    expect(legacy.warnings.some(w => /not sized from the site's daily energy/.test(w))).toBe(true);
  });

  it("sizeSystem builds the energy target: 3 kWp -> ceil(3000 / 620) = 5 panels = 3.1 kWp", () => {
    const result = sizeSystem({ ...base, architecture: "grid-tied" });
    expect(result.pv.panel.watts).toBe(620);
    expect(result.pv.panelCount).toBe(5);
    expect(result.pv.actualKwp).toBeCloseTo(3.1, 9);
    expect(result.pv.energyBasis?.dailyKwhToSupply).toBeCloseTo(12, 6);
  });

  it("a large energy target selects a larger inverter: 600 kWh/day exported at 4 -> 150 kWp, inverter >= 150 / 1.3 = 115.4 kW", () => {
    const result = sizeSystem({ ...base, dailyLoadKwh: 600, peakLoadKw: 40, exportAllowed: true, architecture: "grid-tied" });
    expect(result.pv.actualKwp).toBeGreaterThanOrEqual(150);
    expect(result.pv.actualKwp).toBeLessThan(150.62);
    expect(result.inverter.acKw).toBeGreaterThanOrEqual(150 / 1.3);
  });
});

describe("least-waste array goal (export not allowed)", () => {
  // Every month: one kWp gives 0.25 kW in each of hours 10-13 (1 kWh/day) and
  // nothing else. Load is a flat 1 kW (24 kWh/day, 12 in sun hours).
  const profile = Array.from({ length: 24 }, (_, h) => (h >= 10 && h < 14 ? 0.25 : 0));
  const profiles = Array.from({ length: 12 }, () => profile);
  const request = {
    ...DEFAULT_SIZING_REQUEST,
    dailyLoadKwh: 24,
    peakLoadKw: 1,
    essentialLoadKw: 0,
    backupHours: 0,
    architecture: "grid-tied" as const,
    loadKwByHour: new Array(24).fill(1),
    specificYieldKwhPerKwpDay: 1,
    solarKwPerKwpByMonthHour: profiles,
    pvSizingGoal: "least-waste" as const,
  };

  it("expected waste: above 4 kWp each sun hour wastes 0.25K - 1, so waste = 1 - 4/K", () => {
    const options = { evDaytimeKwh: 0, nightKwh: 12, batteryUsableKwh: 0, batteryChargeKw: 0, roundTripEffFrac: 1 };
    expect(expectedWastedFrac(4, profiles, new Array(24).fill(1), options)).toBeCloseTo(0, 12);
    expect(expectedWastedFrac(8, profiles, new Array(24).fill(1), options)).toBeCloseTo(0.5, 12);
  });

  it("no storage: 1 - 4/K = 0.1 gives K = 4 / 0.9 = 4.444 kWp (daily-energy would give 12 kWp)", () => {
    expect(energyPvTarget(request, "grid-tied", 0, 1)?.targetKwp).toBeCloseTo(4 / 0.9, 6);
    expect(energyPvTarget({ ...request, pvSizingGoal: "daily-energy" }, "grid-tied", 0, 1)?.targetKwp).toBeCloseTo(12, 9);
  });

  it("a lossless 2 kWh battery absorbs 2 kWh/day: waste = (K - 4 - 2) / K = 0.1 gives K = 6 / 0.9 = 6.667 kWp", () => {
    expect(energyPvTarget(request, "hybrid", 2, 1, 100)?.targetKwp).toBeCloseTo(6 / 0.9, 6);
  });

  it("rounds panels down so the limit holds: floor(4,444 / 620) = 7 panels = 4.34 kWp, waste 1 - 4/4.34 = 7.8%", () => {
    const result = sizeSystem(request);
    expect(result.pv.panelCount).toBe(7);
    expect(result.pv.actualKwp).toBeCloseTo(4.34, 9);
    expect(result.pv.energyBasis?.goal).toBe("least-waste");
  });

  it("is ignored when export is allowed (nothing is wasted): 24 kWh / 1 = 24 kWp", () => {
    expect(energyPvTarget({ ...request, exportAllowed: true }, "grid-tied", 0, 1)?.targetKwp).toBeCloseTo(24, 9);
  });
});

describe("string and battery bank design rules", () => {
  const stringsOf = (result: ReturnType<typeof sizeSystem>) => {
    const { panelCount, panelsPerString, stringCount } = result.pv;
    return { panelCount, panelsPerString, stringCount, shortString: panelCount - (stringCount - 1) * panelsPerString };
  };

  it("builds the default array from equal full strings when strings must share an MPPT", () => {
    // 8 kW inverter with 2 MPPTs: 17 panels were laid out as 7 + 7 + 3, three
    // strings on two inputs. 18 panels form 3 equal strings of 6.
    const result = sizeSystem(DEFAULT_SIZING_REQUEST);
    const layout = stringsOf(result);
    expect(layout.panelCount % layout.panelsPerString).toBe(0);
    expect(layout).toMatchObject({ panelCount: 18, panelsPerString: 6, stringCount: 3 });
    expect(result.warnings.some((warning) => /equal full strings/.test(warning))).toBe(false);
  });

  it("keeps a shorter last string when every string has its own MPPT", () => {
    // 12 kW peak, three phase: a 4-MPPT inverter. An uneven array is sound
    // there as long as the short string still reaches the MPPT window.
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 12, essentialLoadKw: 5.7, backupHours: 12, phase: "3P", targetPvKwp: 19.2 });
    const layout = stringsOf(result);
    expect(result.inverter.product.mpptCount * result.inverter.units).toBeGreaterThanOrEqual(layout.stringCount);
    expect(layout.panelCount).toBe(31);
    expect(layout.shortString).toBe(7);
    expect(result.warnings.some((warning) => /equal full strings/.test(warning))).toBe(false);
  });

  it("never sizes an automatic array that leaves unequal strings on a shared MPPT", () => {
    for (let peakLoadKw = 2; peakLoadKw <= 120; peakLoadKw += 3.5) {
      const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw, essentialLoadKw: Math.min(2.5, peakLoadKw) });
      const layout = stringsOf(result);
      const inputs = result.inverter.product.mpptCount * result.inverter.units;
      const sound = layout.shortString === layout.panelsPerString || layout.stringCount <= inputs;
      expect(sound, `${peakLoadKw} kW: ${JSON.stringify(layout)} on ${inputs} MPPT inputs`).toBe(true);
    }
  });

  it("pairs a high-voltage battery only with a high-voltage inverter, inside its window across the charge range", () => {
    for (const backupHours of [2, 4, 8, 12]) {
      const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 12, essentialLoadKw: 5.7, backupHours, phase: "3P" });
      const inverter = result.inverter.product;
      expect(result.battery.product?.batteryClass).toBe(inverter.batteryClass);
      expect(inverter.batteryClass).toBe("HV");
      // Nearly empty (2.8 V per cell) and fully charged (3.6 V per cell) against 3.2 V nominal.
      expect(result.battery.bankVoltageV * 0.875).toBeGreaterThanOrEqual(inverter.batteryVoltageMinV!);
      expect(result.battery.bankVoltageV * 1.125).toBeLessThanOrEqual(inverter.batteryVoltageMaxV!);
    }
  });

  it("adds a module rather than sit at the bottom of the inverter's battery window", () => {
    // 3 x 51.2 V = 153.6 V is above the 150 V minimum at nominal voltage but
    // falls to 134 V when nearly empty; 4 modules stay above it (179 V).
    const result = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 12, essentialLoadKw: 5.7, backupHours: 4, phase: "3P" });
    expect(result.battery.modulesPerBank).toBeGreaterThanOrEqual(4);
  });
});

