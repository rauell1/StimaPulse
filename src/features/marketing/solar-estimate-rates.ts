import { APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_DC2, EPRA_KPLC_EMOBILITY_TOU, computeAllInRate, type ReviewedTariffProfile } from "@/domain/tariffs";
import { ESTIMATE_ASSUMPTIONS, type TariffRates } from "./solar-estimate";

function averageRate(profile: ReviewedTariffProfile, hours: number[]): number {
  const rateAt = (hour: number) => {
    const window = profile.structure.energyWindows.find(w => hour >= w.startHour && hour < w.endHour);
    const base = window?.pricePerKwhMinor ?? 0;
    return profile.structure.surcharges ? computeAllInRate(base, profile.structure.surcharges) : Math.round(base * (1 + profile.structure.taxFrac));
  };
  return Math.round(hours.reduce((sum, hour) => sum + rateAt(hour), 0) / hours.length);
}

/** Server-side reduction of a reviewed tariff to the three rates the public estimate needs, so the browser never loads the tariff schema. */
export function tariffRates(profile: ReviewedTariffProfile): TariffRates {
  const { solarStartHour, solarEndHour } = ESTIMATE_ASSUMPTIONS;
  const all = Array.from({ length: 24 }, (_, hour) => hour);
  return {
    slug: profile.slug,
    label: profile.customerClass,
    averageMinor: averageRate(profile, all),
    solarHoursMinor: averageRate(profile, all.filter(hour => hour >= solarStartHour && hour < solarEndHour)),
    otherHoursMinor: averageRate(profile, all.filter(hour => hour < solarStartHour || hour >= solarEndHour)),
  };
}

/** Tariff classes offered by the public calculator, with the domestic class most bill payers are on as the default. */
export function publicCalculatorTariffs() {
  return { tariffs: [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU].map(tariffRates), defaultTariff: EPRA_KPLC_DC2.slug };
}
