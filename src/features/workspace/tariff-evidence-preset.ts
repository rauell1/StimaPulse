import type { PlanDraft } from "./plan-draft";
import { marketFor } from "./plan-draft";
import { computeAllInRate, type ReviewedTariffProfile } from "@/domain/tariffs";
import type { TariffEvidencePreset } from "./components/tariff-evidence-fields";
/** A matching published source still needs the customer's explicit bill confirmation. */
export function tariffEvidencePreset(draft: PlanDraft, profiles: readonly ReviewedTariffProfile[]): TariffEvidencePreset | null {
  const market = marketFor(draft.countryCode);
  const divisor = 10 ** market.minorUnitExponent;
  const profile = profiles.filter(item => item.countryCode === draft.countryCode && item.currency === market.currency).find(item => {
    const off = item.structure.energyWindows[0]?.pricePerKwhMinor ?? 0;
    const peak = item.structure.energyWindows.find(window => window.startHour >= 6 && window.startHour < 22)?.pricePerKwhMinor ?? 0;
    const matches = (offRate: number, peakRate: number) => Math.abs(draft.offPeakPriceMajor - offRate / divisor) < .01 && Math.abs(draft.peakPriceMajor - peakRate / divisor) < .01;
    return (matches(off, peak) || matches(computeAllInRate(off, item.structure.surcharges), peak > 0 ? computeAllInRate(peak, item.structure.surcharges) : 0)) && (draft.demandChargePerKwMajor ?? null) === (item.structure.demandChargeMinorPerKwMonth / divisor || null);
  });
  return profile ? { label: profile.customerClass, utility: profile.utility, priceSummary: `${market.currency} ${draft.offPeakPriceMajor.toFixed(market.minorUnitExponent)}/kWh${draft.peakPriceMajor > draft.offPeakPriceMajor && draft.peakEndHour > draft.peakStartHour ? ` off-peak; ${draft.peakPriceMajor.toFixed(market.minorUnitExponent)}/kWh peak` : ""}`,
    sourceUrl: profile.sourceUrl, reviewedAt: profile.lastReviewed, effectiveFrom: profile.effectiveFrom, effectiveTo: profile.effectiveTo } : null;
}
