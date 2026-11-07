import type { BuildableSystem, QuotationExtra } from "@/domain/sizing";
import {
  APPROVED_REGIONAL_TARIFFS,
  computeAllInRate,
  EPRA_KPLC_EMOBILITY_TOU,
  KPLC_STANDARD_SURCHARGES,
  type ReviewedTariffProfile,
} from "@/domain/tariffs";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { LOAD_PRESETS, presetCurve } from "./load-presets";
import type { StudioLoad } from "./types";

export const STORAGE_KEY = "stimapulse.studio.v1";

/** The sunshine source named when the planner chooses the national average on purpose. */
export const KENYA_AVERAGE_SOURCE = "Kenya national average (StimaPulse market climatology), confirmed by the planner";

export const KPLC_SCHEDULES: readonly ReviewedTariffProfile[] = [
  ...APPROVED_REGIONAL_TARIFFS,
  EPRA_KPLC_EMOBILITY_TOU,
];

export function extractScheduleRates(profile: ReviewedTariffProfile, allIn: boolean) {
  const windows = profile.structure.energyWindows;
  const minMinor = Math.min(...windows.map(w => w.pricePerKwhMinor));
  const maxMinor = Math.max(...windows.map(w => w.pricePerKwhMinor));
  const peakWin = windows.find(w => w.pricePerKwhMinor === maxMinor && maxMinor > minMinor);
  const surcharges = profile.structure.surcharges ?? KPLC_STANDARD_SURCHARGES;
  const offPeakMinor = allIn ? computeAllInRate(minMinor, surcharges) : minMinor;
  const peakMinor = allIn ? computeAllInRate(maxMinor, surcharges) : maxMinor;
  return {
    offPeakPriceMajor: offPeakMinor / 100,
    peakPriceMajor: peakMinor / 100,
    peakStartHour: peakWin ? peakWin.startHour : 18,
    peakEndHour: peakWin ? peakWin.endHour : 22,
    demandChargePerKwMajor:
      profile.structure.demandChargeMinorPerKwMonth > 0
        ? profile.structure.demandChargeMinorPerKwMonth / 100
        : null,
  };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Scales the 24-hour demand curve so its daily sum equals `targetDailyKwh`.
 * If the current curve sums to zero, uses the active preset shape.
 */
export function scaleLoadToDailyKwh(load: StudioLoad, targetDailyKwh: number): StudioLoad {
  if (!Number.isFinite(targetDailyKwh) || targetDailyKwh < 0) return load;
  if (targetDailyKwh === 0) {
    return { ...load, kwByHour: new Array(24).fill(0) };
  }
  const currentDaily = load.kwByHour.reduce((a, b) => a + b, 0);
  if (currentDaily > 0) {
    const factor = targetDailyKwh / currentDaily;
    return {
      ...load,
      kwByHour: load.kwByHour.map(kw => round3(kw * factor)),
    };
  }
  const preset = LOAD_PRESETS.find(item => item.id === load.presetId) ?? LOAD_PRESETS[0]!;
  return {
    ...load,
    kwByHour: presetCurve(preset, targetDailyKwh),
  };
}

/**
 * Reshapes the 24-hour curve so its peak hour matches `targetPeakKw`.
 * When `targetPeakKw` lies between the average hourly load and the daily total,
 * non-peak hours are counter-scaled so the daily kWh total stays unchanged.
 */
export function reshapeLoadToPeakKw(load: StudioLoad, targetPeakKw: number): StudioLoad {
  if (!Number.isFinite(targetPeakKw) || targetPeakKw <= 0) return load;
  const hours = [...load.kwByHour];
  const daily = hours.reduce((a, b) => a + b, 0);
  if (daily <= 0) {
    hours[12] = round3(targetPeakKw);
    return { ...load, presetId: "custom", kwByHour: hours };
  }
  let peakIndex = 0;
  for (let i = 1; i < hours.length; i += 1) {
    if (hours[i]! > hours[peakIndex]!) peakIndex = i;
  }
  const currentPeak = hours[peakIndex]!;
  const restSum = daily - currentPeak;
  const average = daily / 24;

  if (targetPeakKw < average) {
    return {
      ...load,
      presetId: "custom",
      kwByHour: hours.map(kw => round3((kw / Math.max(currentPeak, 1e-6)) * targetPeakKw)),
    };
  }

  if (targetPeakKw <= daily && restSum > 0) {
    const scale = (daily - targetPeakKw) / restSum;
    const next = hours.map((kw, idx) =>
      idx === peakIndex ? round3(targetPeakKw) : round3(Math.min(targetPeakKw, kw * scale)),
    );
    return { ...load, presetId: "custom", kwByHour: next };
  }

  hours[peakIndex] = round3(targetPeakKw);
  return { ...load, presetId: "custom", kwByHour: hours };
}

export function isInverterOverridden(draft: PlanDraft): boolean {
  return Boolean(draft.selectedInverterId) || draft.installedInverterUnits !== undefined;
}

export function isPanelOverridden(draft: PlanDraft): boolean {
  return (
    Boolean(draft.selectedPanelId) ||
    draft.installedPanelCount !== undefined ||
    draft.installedPanelsPerString !== undefined
  );
}

export function isBatteryOverridden(draft: PlanDraft): boolean {
  return (
    Boolean(draft.selectedBatteryId) ||
    draft.installedBatteryBanks !== undefined ||
    draft.installedBatteryModulesPerBank !== undefined
  );
}

export function overrideInverterUnits(
  draft: PlanDraft,
  sizing: BuildableSystem | null,
  units: number | undefined,
): Partial<PlanDraft> {
  return {
    selectedInverterId: draft.selectedInverterId ?? sizing?.inverter.product.id ?? null,
    installedInverterUnits: units,
    autoSize: true,
  };
}

export function resetInverterOverrides(): Partial<PlanDraft> {
  return {
    selectedInverterId: null,
    installedInverterUnits: undefined,
  };
}

export function overridePanelCount(
  draft: PlanDraft,
  sizing: BuildableSystem | null,
  count: number | undefined,
): Partial<PlanDraft> {
  return {
    selectedPanelId: draft.selectedPanelId ?? sizing?.pv.panel.id ?? null,
    installedPanelCount: count,
    autoSize: true,
  };
}

export function overridePanelsPerString(
  draft: PlanDraft,
  sizing: BuildableSystem | null,
  panelsPerString: number | undefined,
): Partial<PlanDraft> {
  return {
    selectedPanelId: draft.selectedPanelId ?? sizing?.pv.panel.id ?? null,
    installedPanelsPerString: panelsPerString,
    autoSize: true,
  };
}

export function resetPanelOverrides(): Partial<PlanDraft> {
  return {
    selectedPanelId: null,
    installedPanelCount: undefined,
    installedPanelsPerString: undefined,
  };
}

export function overrideBatteryLayout(
  draft: PlanDraft,
  sizing: BuildableSystem | null,
  patch: { banks?: number | undefined; modulesPerBank?: number | undefined },
  enableBothFromAuto = false,
): Partial<PlanDraft> {
  const selectedBatteryId = draft.selectedBatteryId ?? sizing?.battery.product?.id ?? null;
  const nextBanks =
    "banks" in patch
      ? patch.banks
      : enableBothFromAuto
        ? (draft.installedBatteryBanks ?? sizing?.battery.banks ?? 1)
        : draft.installedBatteryBanks;
  const nextModulesPerBank =
    "modulesPerBank" in patch
      ? patch.modulesPerBank
      : enableBothFromAuto
        ? (draft.installedBatteryModulesPerBank ?? sizing?.battery.modulesPerBank ?? 1)
        : draft.installedBatteryModulesPerBank;
  return {
    selectedBatteryId,
    installedBatteryBanks: nextBanks,
    installedBatteryModulesPerBank: nextModulesPerBank,
    autoSize: true,
  };
}

export function resetBatteryOverrides(): Partial<PlanDraft> {
  return {
    selectedBatteryId: null,
    installedBatteryBanks: undefined,
    installedBatteryModulesPerBank: undefined,
  };
}

export function addQuotationExtra(current: readonly QuotationExtra[] | undefined): QuotationExtra[] {
  const list = [...(current ?? [])];
  if (list.length >= 30) return list;
  let seq = list.length + 1;
  while (list.some(item => item.id === `item-${seq}`)) seq += 1;
  list.push({
    id: `item-${seq}`,
    description: `Additional item ${seq}`,
    quantity: 1,
    unit: "lot",
    unitPrice: 0,
    source: "Custom quotation entry",
    confidence: "estimated",
  });
  return list;
}

export function updateQuotationExtra(
  current: readonly QuotationExtra[] | undefined,
  id: string,
  patch: Partial<QuotationExtra>,
): QuotationExtra[] {
  return (current ?? []).map(item => (item.id === id ? { ...item, ...patch } : item));
}

export function removeQuotationExtra(
  current: readonly QuotationExtra[] | undefined,
  id: string,
): QuotationExtra[] {
  return (current ?? []).filter(item => item.id !== id);
}

export function costPerKwpMajor(totalCostMajor: number, actualKwp: number): number | null {
  if (!(actualKwp > 0) || !Number.isFinite(totalCostMajor)) return null;
  return Math.round(totalCostMajor / actualKwp);
}
