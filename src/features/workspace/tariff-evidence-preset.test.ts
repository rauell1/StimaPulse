import { expect, it } from "vitest";
import { EPRA_KPLC_DC1 } from "@/domain/tariffs";
import { defaultDraft } from "./plan-draft";
import { tariffEvidencePreset } from "./tariff-evidence-preset";
function draft() { return { ...defaultDraft(), offPeakPriceMajor: EPRA_KPLC_DC1.structure.energyWindows[0]!.pricePerKwhMinor / 100, peakPriceMajor: 0, demandChargePerKwMajor: null }; }
it("matches the published flat tariff without describing a free peak period", () => {
  const preset = tariffEvidencePreset(draft(), [EPRA_KPLC_DC1]);
  expect(preset?.sourceUrl).toBe(EPRA_KPLC_DC1.sourceUrl); expect(preset?.priceSummary).not.toContain("peak");
});
it("does not silently carry published evidence to edited rates or another currency", () => {
  expect(tariffEvidencePreset({ ...draft(), offPeakPriceMajor: 999 }, [EPRA_KPLC_DC1])).toBeNull();
  expect(tariffEvidencePreset(draft(), [{ ...EPRA_KPLC_DC1, currency: "USD" }])).toBeNull();
});
it("uses the market's minor unit exponent for zero-decimal currencies", () => {
  const profile = { ...EPRA_KPLC_DC1, countryCode: "UG", currency: "UGX" };
  const preset = tariffEvidencePreset({ ...draft(), countryCode: "UG", offPeakPriceMajor: profile.structure.energyWindows[0]!.pricePerKwhMinor }, [profile]);
  expect(preset).not.toBeNull(); expect(preset?.priceSummary).toMatch(/^UGX \d+\/kWh$/);
});
