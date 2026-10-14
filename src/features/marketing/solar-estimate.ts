/**
 * Quick public solar, battery and EV charging estimate.
 *
 * This is a transparent rule-of-thumb model for first-look visitors, not the
 * authoritative sizing engine: it uses a market's monthly peak sun hours, a
 * fixed performance ratio and the reviewed tariff's all-in rates. Every
 * assumption is exported so the page can show it next to the result.
 */
export const ESTIMATE_ASSUMPTIONS = {
  /** Fraction of nameplate energy delivered after heat, soiling, wiring and inverter losses. */
  performanceRatio: 0.78,
  panelWatts: 620,
  /** Roof area per panel, including spacing between rows and edges. */
  roofAreaPerPanelM2: 2.8,
  batteryDepthOfDischarge: 0.9,
  batteryRoundTripEfficiency: 0.92,
  evChargingEfficiency: 0.9,
  /** Solar hours used to split time-of-use rates into daytime and other hours. */
  solarStartHour: 6,
  solarEndHour: 18,
} as const;

const INVERTER_SIZES_KW = [3, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const EV_TYPES = [
  { id: "car", label: "Electric car", kwhPer100Km: 16 },
  { id: "motorcycle", label: "Electric motorcycle (boda boda)", kwhPer100Km: 4 },
  { id: "van", label: "Electric delivery van", kwhPer100Km: 22 },
  { id: "bus", label: "Electric bus", kwhPer100Km: 110 },
] as const;

export type EvTypeId = (typeof EV_TYPES)[number]["id"];

export interface TariffRates {
  slug: string;
  label: string;
  /** Average all-in rate across the day, in KES minor units per kWh. */
  averageMinor: number;
  /** Average all-in rate during solar hours. */
  solarHoursMinor: number;
  /** Average all-in rate outside solar hours (evening and night). */
  otherHoursMinor: number;
}

export interface EstimateInput {
  monthlyKwh: number;
  /** Share of the site's own use that happens during solar hours, 0 to 100. */
  daytimeSharePct: number;
  /** Load kept running during an outage, kW. Zero means no battery. */
  essentialKw: number;
  backupHours: number;
  evType: EvTypeId;
  evCount: number;
  evDailyKm: number;
  evChargesInDaytime: boolean;
  /** Share of the solar-servable energy to cover, 0 to 100. */
  coveragePct: number;
  /** Optional total installed price from a supplier quote, KES. */
  quotedPriceKes?: number;
}

export interface MonthEstimate {
  month: number;
  generationKwh: number;
  usedKwh: number;
  savingsKes: number;
}

export interface Estimate {
  dailyUseKwh: number;
  evDailyKwh: number;
  pvKwp: number;
  panelCount: number;
  roofAreaM2: number;
  inverterKw: number;
  batteryUsableKwh: number;
  batteryNominalKwh: number;
  annualGenerationKwh: number;
  annualUsedKwh: number;
  annualSavingsKes: number;
  monthlyBillKes: number;
  billOffsetPct: number;
  paybackYears: number | null;
  months: MonthEstimate[];
}

const clamp = (value: number, min: number, max: number) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Converts a monthly bill into energy using the tariff's average all-in rate. */
export function kwhFromBill(billKes: number, rates: TariffRates): number {
  return rates.averageMinor > 0 ? Math.max(0, billKes) / (rates.averageMinor / 100) : 0;
}

export function estimateSolar(raw: EstimateInput, rates: TariffRates, monthlyPeakSunHours: readonly number[]): Estimate {
  const a = ESTIMATE_ASSUMPTIONS;
  const monthlyKwh = clamp(raw.monthlyKwh, 0, 10_000_000);
  const daytimeShare = clamp(raw.daytimeSharePct, 0, 100) / 100;
  const essentialKw = clamp(raw.essentialKw, 0, 100_000);
  const backupHours = essentialKw > 0 ? clamp(raw.backupHours, 0, 72) : 0;
  const coverage = clamp(raw.coveragePct, 0, 100) / 100;
  const ev = EV_TYPES.find(type => type.id === raw.evType) ?? EV_TYPES[0];
  const evDailyKwh = clamp(raw.evCount, 0, 10_000) * clamp(raw.evDailyKm, 0, 2_000) * ev.kwhPer100Km / 100 / a.evChargingEfficiency;

  const siteDailyKwh = monthlyKwh * 12 / 365;
  const dailyUseKwh = siteDailyKwh + evDailyKwh;
  const daytimeKwh = siteDailyKwh * daytimeShare + (raw.evChargesInDaytime ? evDailyKwh : 0);
  const otherKwh = dailyUseKwh - daytimeKwh;

  const batteryUsableKwh = essentialKw * backupHours;
  // A backup battery also carries surplus solar into the evening, up to its usable size.
  const shiftedKwh = Math.min(batteryUsableKwh, otherKwh);
  const dailyTargetKwh = (daytimeKwh + shiftedKwh / a.batteryRoundTripEfficiency) * coverage;

  const averagePsh = monthlyPeakSunHours.reduce((sum, value) => sum + value, 0) / monthlyPeakSunHours.length;
  const rawKwp = averagePsh > 0 ? dailyTargetKwh / (averagePsh * a.performanceRatio) : 0;
  const panelCount = rawKwp > 0 ? Math.ceil(rawKwp * 1000 / a.panelWatts) : 0;
  const pvKwp = panelCount * a.panelWatts / 1000;
  const inverterNeedKw = Math.max(pvKwp / 1.25, essentialKw * 1.25);
  const inverterKw = inverterNeedKw > 0 ? INVERTER_SIZES_KW.find(size => size >= inverterNeedKw) ?? Math.ceil(inverterNeedKw / 50) * 50 : 0;

  const solarRate = rates.solarHoursMinor / 100;
  const otherRate = rates.otherHoursMinor / 100;
  const months = monthlyPeakSunHours.map((psh, index) => {
    const days = DAYS_IN_MONTH[index] ?? 30;
    const generationKwh = pvKwp * psh * a.performanceRatio * days;
    const direct = Math.min(generationKwh, daytimeKwh * days);
    const toBattery = Math.min(generationKwh - direct, shiftedKwh / a.batteryRoundTripEfficiency * days);
    const fromBattery = toBattery * a.batteryRoundTripEfficiency;
    return { month: index + 1, generationKwh, usedKwh: direct + fromBattery, savingsKes: direct * solarRate + fromBattery * otherRate };
  });

  const annualGenerationKwh = months.reduce((sum, m) => sum + m.generationKwh, 0);
  const annualUsedKwh = months.reduce((sum, m) => sum + m.usedKwh, 0);
  const annualSavingsKes = months.reduce((sum, m) => sum + m.savingsKes, 0);
  const annualBillKes = (daytimeKwh * solarRate + otherKwh * otherRate) * 365;
  const quoted = raw.quotedPriceKes !== undefined && Number.isFinite(raw.quotedPriceKes) && raw.quotedPriceKes > 0 ? raw.quotedPriceKes : null;

  return {
    dailyUseKwh, evDailyKwh, pvKwp, panelCount,
    roofAreaM2: panelCount * a.roofAreaPerPanelM2,
    inverterKw,
    batteryUsableKwh,
    batteryNominalKwh: batteryUsableKwh / a.batteryDepthOfDischarge,
    annualGenerationKwh, annualUsedKwh, annualSavingsKes,
    monthlyBillKes: annualBillKes / 12,
    billOffsetPct: annualBillKes > 0 ? annualSavingsKes / annualBillKes * 100 : 0,
    paybackYears: quoted !== null && annualSavingsKes > 0 ? quoted / annualSavingsKes : null,
    months,
  };
}
