import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG, DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { defaultDraft } from "@/features/workspace/plan-draft";
import { LOAD_PRESETS, presetCurve } from "./load-presets";
import {
  addQuotationExtra,
  costPerKwpMajor,
  isBatteryOverridden,
  isInverterOverridden,
  isPanelOverridden,
  overrideBatteryLayout,
  overrideInverterUnits,
  overridePanelCount,
  overridePanelsPerString,
  removeQuotationExtra,
  resetBatteryOverrides,
  resetInverterOverrides,
  resetPanelOverrides,
  reshapeLoadToPeakKw,
  scaleLoadToDailyKwh,
  updateQuotationExtra,
} from "./sheet-helpers";
import type { StudioLoad } from "./types";

const commercialPreset = LOAD_PRESETS.find(item => item.id === "commercial")!;

function sampleLoad(): StudioLoad {
  return {
    presetId: "commercial",
    kwByHour: presetCurve(commercialPreset),
    growthPctPerYear: 3,
    designYears: 0,
  };
}

describe("sheet-helpers", () => {
  it("scales a 24-hour load curve to an exact daily kWh total", () => {
    const scaled = scaleLoadToDailyKwh(sampleLoad(), 240);
    const sum = scaled.kwByHour.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(240, 1);
  });

  it("reshapes peak kW while preserving daily kWh when peak is between average and daily total", () => {
    const initial = scaleLoadToDailyKwh(sampleLoad(), 240);
    const reshaped = reshapeLoadToPeakKw(initial, 32);
    expect(Math.max(...reshaped.kwByHour)).toBeCloseTo(32, 2);
    expect(reshaped.kwByHour.reduce((a, b) => a + b, 0)).toBeCloseTo(240, 0);
  });

  it("pins the automatic model when overriding inverter, panel or battery quantities and clears on reset", () => {
    const draft = defaultDraft();
    const sizing = sizeSystem(DEFAULT_SIZING_REQUEST, DEFAULT_SIZING_CATALOG);

    const invPatch = overrideInverterUnits(draft, sizing, 2);
    const withInv = { ...draft, ...invPatch };
    expect(isInverterOverridden(withInv)).toBe(true);
    expect(withInv.selectedInverterId).toBe(sizing.inverter.product.id);
    expect(withInv.installedInverterUnits).toBe(2);
    expect(isInverterOverridden({ ...withInv, ...resetInverterOverrides() })).toBe(false);

    const panelPatch = {
      ...overridePanelCount(draft, sizing, 24),
      ...overridePanelsPerString(draft, sizing, 8),
    };
    const withPanel = { ...draft, ...panelPatch };
    expect(isPanelOverridden(withPanel)).toBe(true);
    expect(withPanel.selectedPanelId).toBe(sizing.pv.panel.id);
    expect(withPanel.installedPanelCount).toBe(24);
    expect(withPanel.installedPanelsPerString).toBe(8);
    expect(isPanelOverridden({ ...withPanel, ...resetPanelOverrides() })).toBe(false);

    const batPatch = overrideBatteryLayout(draft, sizing, { banks: 2 }, true);
    const withBat = { ...draft, ...batPatch };
    expect(isBatteryOverridden(withBat)).toBe(true);
    expect(withBat.selectedBatteryId).toBe(sizing.battery.product?.id ?? null);
    expect(withBat.installedBatteryBanks).toBe(2);
    expect(withBat.installedBatteryModulesPerBank).toBe(sizing.battery.modulesPerBank);
    expect(isBatteryOverridden({ ...withBat, ...resetBatteryOverrides() })).toBe(false);
  });

  it("adds, updates, and removes quotation extras up to 30 unique items", () => {
    let extras = addQuotationExtra(undefined);
    expect(extras).toHaveLength(1);
    expect(extras[0]?.id).toBe("item-1");

    extras = updateQuotationExtra(extras, "item-1", {
      description: "Scaffolding and roof crane",
      quantity: 2,
      unitPrice: 45_000,
    });
    expect(extras[0]?.description).toBe("Scaffolding and roof crane");
    expect(extras[0]?.quantity).toBe(2);
    expect(extras[0]?.unitPrice).toBe(45_000);

    extras = removeQuotationExtra(extras, "item-1");
    expect(extras).toHaveLength(0);
  });

  it("computes cost per kWp cleanly", () => {
    expect(costPerKwpMajor(1_500_000, 10)).toBe(150_000);
    expect(costPerKwpMajor(1_500_000, 0)).toBeNull();
  });
});
