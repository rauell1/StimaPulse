import { describe, expect, it } from "vitest";
import { sizeSystem, DEFAULT_SIZING_REQUEST } from ".";

/**
 * Reference test grounded in the source workbook
 * (solar_sizing_calculator_Final, "SOLAR HYBRID SYSTEM SIZING CALCULATOR").
 *
 * Each expectation cites the workbook rule it locks, so a future change to
 * the engine or catalog that silently drifts from the engineer's tool is
 * caught. The golden numbers were hand-verified against the workbook's
 * formulas, not merely captured from the current output.
 *
 * Case: 40 kW peak / 20 kW essential / 4 h backup, HV hybrid, 620 W panels,
 * no solar yield supplied (so the array follows the workbook's DC/AC rule),
 * 10 degC min ambient, DC/AC 1.30.
 */
const REQUEST = {
  ...DEFAULT_SIZING_REQUEST,
  peakLoadKw: 40,
  essentialLoadKw: 20,
  backupHours: 4,
  dcAcRatio: 1.3,
  panelWatts: 620,
  minimumAmbientC: 10,
};

describe("sizing reference case (vs. source workbook)", () => {
  const s = sizeSystem(REQUEST);

  it("inverter carries the workbook's 25% peak margin", () => {
    // Workbook: "Suggested inverter size = Peak load x 1.25 safety margin".
    expect(s.inverter.acKw).toBeGreaterThanOrEqual(REQUEST.peakLoadKw * 1.25);
    expect(s.inverter.product.id).toBe("solis-eh-hv-50-3p");
    expect(s.inverter.units).toBe(1);
    expect(s.phase).toBe("3P");
  });

  it("PV uses the 1.30 DC/AC oversize on total inverter AC capacity", () => {
    // Workbook C: "Target PV = total inverter kW x DC/AC oversize ratio (1.30)".
    expect(s.pv.dcAcRatio).toBe(1.3);
    expect(s.pv.panel.id).toBe("jinko-620");
    expect(s.pv.panelCount).toBe(105);
    expect(s.pv.actualKwp).toBe(65.1);
  });

  it("cold-temperature string sizing matches the workbook Voc rule", () => {
    // Workbook: coldest-case string Voc = panel Voc x (1 + (25 - Tmin) x
    // 0.0029). For jinko-620 (Voc 53.87) at 10 degC that is 56.21 V; the
    // Solis EH HV 850 V window admits floor(850/56.21) = 15 panels per string.
    expect(s.pv.panelsPerString).toBe(15);
    expect(s.pv.stringCount).toBe(7);
  });

  it("HV battery is the cheapest layout that meets energy, voltage and power", () => {
    // Requirement: 20 kW x 4 h / (0.9 DoD x 0.8 EoL x sqrt(0.92)) = 115.84 kWh
    // nameplate. Installed cost of the procurable HV candidates that fit the
    // Solis 150-850 V window (modules x price + banks x BDU):
    //   Stack100 (5.12 kWh): 24 modules in 2 towers = 3,180,000 + 190,000 = 3,370,000
    //   STACK280 1C (14.3 kWh): 9 modules in 1 bank = 2,437,560 + 95,000 = 2,532,560
    //   STACK280 0.7C: 9 x 288,877 + 95,000 = 2,694,893
    //   STACK280 0.5C: 9 x 292,878 + 95,000 = 2,730,902
    // STACK280 1C is cheapest, so it is chosen (the old rule kept Stack100 below
    // 150 kWh, costing 837,440 more before installation and VAT).
    expect(s.battery.product?.id).toBe("dyness-stack280-1c");
    expect(s.battery.modules).toBe(9);
    expect(s.battery.banks).toBe(1);
    expect(s.battery.bankVoltageV).toBeCloseTo(9 * 51.2, 2);
    const inv = s.inverter.product;
    expect(s.battery.bankVoltageV).toBeGreaterThanOrEqual(inv.batteryVoltageMinV!);
    expect(s.battery.bankVoltageV).toBeLessThanOrEqual(inv.batteryVoltageMaxV!);
    // Discharge power: min(128.7 kWh x 1C x sqrt(0.92) = 123.4,
    // 460.8 V x 70 A x sqrt(0.92) = 30.94, 50 kW AC) = 30.94 kW >= 20 kW essential.
    expect(s.battery.maxPowerKw).toBeCloseTo(30.94, 2);
  });

  it("battery energy is derated for DoD and end-of-life (improves on the workbook)", () => {
    // The workbook sizes nameplate = peak x hours with NO derating; this
    // engine deliberately applies DoD (90%), end-of-life (80%) and discharge
    // efficiency so the DELIVERED backup meets the target at end of life.
    expect(s.battery.nameplateKwh).toBeCloseTo(9 * 14.3, 6);
    expect(s.battery.usableKwh).toBeCloseTo(s.battery.nameplateKwh * 0.9, 2);
    expect(s.battery.designUsableKwh).toBeCloseTo(s.battery.usableKwh * 0.8, 2);
    // Usable is well below nameplate; the constraint text states this.
    expect(s.battery.designUsableKwh).toBeLessThan(s.battery.nameplateKwh * 0.75);
    expect(s.battery.backupHoursAtEndOfLife).toBeGreaterThanOrEqual(REQUEST.backupHours);
    expect(
      s.constraints.some((c) => /depth of discharge/i.test(c) && /nameplate/i.test(c)),
    ).toBe(true);
  });

  it("cost book applies the workbook's Kenya taxes and rates", () => {
    // Workbook: VAT @ 16%, installation labour = 10% of equipment+BOS.
    expect(s.cost.currency).toBe("KES");
    expect(s.cost.vat).toBe(Math.round(s.cost.preVat * 0.16));
    expect(s.cost.installation).toBe(
      Math.round((s.cost.equipment + s.cost.bos) * 0.1),
    );
    // round(preVat+vat) can differ from round(preVat)+round(vat) by 1.
    expect(Math.abs(s.cost.total - (s.cost.preVat + s.cost.vat))).toBeLessThanOrEqual(1);
    // Fully derived budgetary total (KES), recomputed outside the engine:
    // equipment 105 x 11,900 + 708,000 + 9 x 270,840 + 95,000 = 4,490,060;
    // BOS 1,571,010 (line items, incl. 16 m of 35 mm² DC cable at 843/m and
    // one battery rack, fuse and connector set); installation 10% = 606,107;
    // pre-VAT 6,667,177; VAT 16% = 1,066,748; total 7,733,925.
    expect(s.cost.equipment).toBe(4490060);
    expect(s.cost.bos).toBe(1571010);
    expect(s.cost.total).toBe(7733925);
  });

  it("is deterministic", () => {
    expect(sizeSystem(REQUEST)).toEqual(s);
  });
});
