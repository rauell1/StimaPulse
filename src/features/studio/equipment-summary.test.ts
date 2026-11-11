import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { batteryBankFit, inverterBatteryPort, stringLayout } from "./equipment-summary";

describe("equipment summary", () => {
  // The design from the support screenshot: Solis S6-EH3P15K-H with a 7-module STACK280 bank.
  const hv = sizeSystem({ ...DEFAULT_SIZING_REQUEST, peakLoadKw: 12, essentialLoadKw: 5.7, backupHours: 12, phase: "3P", targetPvKwp: 19.2 });
  const lv = sizeSystem(DEFAULT_SIZING_REQUEST);

  it("says which battery class the inverter takes, with its window", () => {
    expect(hv.inverter.product.model).toBe("S6-EH3P15K-H");
    expect(inverterBatteryPort(hv)).toBe("high-voltage battery port, 150 to 850 V");
    expect(inverterBatteryPort(lv)).toMatch(/^low-voltage \(48 V\) battery port/);
  });

  it("states where the bank voltage sits in that window", () => {
    const fit = batteryBankFit(hv)!;
    expect(fit.ok).toBe(true);
    expect(fit.text).toBe("high-voltage bank at 358 V, inside the inverter's 150 to 850 V battery window");
  });

  it("flags a bank whose class does not match the inverter", () => {
    const mismatched = { ...hv, battery: { ...hv.battery, product: { ...hv.battery.product!, batteryClass: "LV" as const } } };
    const fit = batteryBankFit(mismatched)!;
    expect(fit.ok).toBe(false);
    expect(fit.text).toContain("does not match this inverter's battery port");
  });

  it("describes the real string layout, including a shorter last string", () => {
    expect(stringLayout(lv)).toBe("3 strings of 6");
    expect(hv.pv.panelCount).toBe(31);
    expect(stringLayout(hv)).toBe("3 strings of 8 and 1 of 7, one per MPPT");
  });
});
