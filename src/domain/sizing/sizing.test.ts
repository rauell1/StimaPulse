import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from ".";
import { DEFAULT_SIZING_CATALOG } from "./catalog";

describe("sizeSystem", () => {
  it("returns a deterministic buildable configuration", () => {
    const first = sizeSystem(DEFAULT_SIZING_REQUEST);
    const second = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(first).toEqual(second);
    expect(first.inverter.acKw).toBeGreaterThanOrEqual(
      DEFAULT_SIZING_REQUEST.peakLoadKw * 1.25 * 0.95,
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
