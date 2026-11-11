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
    // Kenya Power schedules bill demand per kVA of maximum demand.
    demandChargeUnit: "kVA" as const,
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
  fallbackBatteryId?: string,
): Partial<PlanDraft> {
  const selectedBatteryId = draft.selectedBatteryId ?? sizing?.battery.product?.id ?? fallbackBatteryId ?? "dyness-stack100";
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
  const wantsStorage = Boolean(nextBanks || nextModulesPerBank);
  return {
    selectedBatteryId,
    installedBatteryBanks: nextBanks,
    installedBatteryModulesPerBank: nextModulesPerBank,
    ...(wantsStorage && draft.architecture === "grid-tied" ? { architecture: "hybrid" } : {}),
    ...(wantsStorage && (!draft.backupHours || draft.backupHours <= 0) ? { backupHours: 4 } : {}),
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

const DAYS_PER_MONTH = 365 / 12;

/**
 * Derives daily electricity use (kWh/day) from a monthly electricity bill and unit tariff rate.
 */
export function dailyKwhFromMonthlyBill(monthlyBillMajor: number, ratePerKwhMajor: number): number {
  if (!Number.isFinite(monthlyBillMajor) || monthlyBillMajor <= 0) return 0;
  const effectiveRate = Number.isFinite(ratePerKwhMajor) && ratePerKwhMajor > 0 ? ratePerKwhMajor : 28;
  return round3(monthlyBillMajor / effectiveRate / DAYS_PER_MONTH);
}

/**
 * Estimates a monthly energy bill from daily electricity use (kWh/day) and unit tariff rate.
 */
export function monthlyBillFromDailyKwh(dailyKwh: number, ratePerKwhMajor: number): number {
  if (!Number.isFinite(dailyKwh) || dailyKwh <= 0) return 0;
  const effectiveRate = Number.isFinite(ratePerKwhMajor) && ratePerKwhMajor > 0 ? ratePerKwhMajor : 28;
  return Math.round(dailyKwh * DAYS_PER_MONTH * effectiveRate);
}

export interface CalculationStepTrace {
  step: string;
  title: string;
  formula: string;
  result: string;
  note: string;
}

/**
 * Builds a transparent, human-readable step-by-step arithmetic trace of the current sizing
 * (inspired by EnergySystemSizer's "Method & Boundaries" and Prosili's engineering notes).
 */
export function buildCalculationTrace(
  sizing: BuildableSystem,
  dailyKwh: number,
  peakKw: number,
  draft: PlanDraft,
): CalculationStepTrace[] {
  const pshList = draft.monthlyPeakSunHours ?? [5.4, 5.7, 5.6, 5.1, 4.8, 4.7, 4.6, 4.8, 5.4, 5.4, 4.9, 5.2];
  const avgPsh = pshList.reduce((a, b) => a + b, 0) / Math.max(pshList.length, 1);
  const monthlyKwh = Math.round(dailyKwh * DAYS_PER_MONTH);
  const perKwp = costPerKwpMajor(sizing.cost.total, sizing.pv.actualKwp);
  const footprintM2 = Math.ceil(sizing.pv.panelCount * 2.6);
  const stringVmp = sizing.pv.panelsPerString * sizing.pv.panel.vmpV;
  const stringVoc = sizing.pv.panelsPerString * sizing.pv.panel.vocV;
  const mpptSpecs = sizing.inverter.product.pvElectricalSpecs;

  const steps: CalculationStepTrace[] = [
    {
      step: "01",
      title: "Site energy demand",
      formula: `${dailyKwh.toFixed(1)} kWh/day x 30.4 days = ${monthlyKwh.toLocaleString("en-KE")} kWh/month`,
      result: `${dailyKwh.toFixed(1)} kWh/day (${peakKw.toFixed(1)} kW peak)`,
      note: `Tariff basis: KES ${draft.offPeakPriceMajor.toFixed(2)}/kWh standard, KES ${draft.peakPriceMajor.toFixed(2)}/kWh evening peak.`,
    },
    {
      step: "02",
      title: "Solar array & whole-panel rounding",
      formula: `${sizing.pv.panelCount} panels x ${sizing.pv.panel.watts} Wp = ${sizing.pv.actualKwp.toFixed(2)} kWp (${sizing.pv.stringCount} strings of ${sizing.pv.panelsPerString})`,
      result: `${sizing.pv.actualKwp.toFixed(1)} kWp (~${footprintM2} m² roof area)`,
      note: `At ${avgPsh.toFixed(1)} peak sun hours/day, DC/AC ratio is ${sizing.pv.dcAcRatio.toFixed(2)} into ${sizing.inverter.acKw.toFixed(1)} kW AC inverter capacity.`,
    },
    {
      step: "03",
      title: "String voltage window check",
      formula: `${sizing.pv.panelsPerString} modules/string -> Vmp ${stringVmp.toFixed(0)} V (STC) / Voc ${stringVoc.toFixed(0)} V (STC)`,
      result: mpptSpecs
        ? `Inverter MPPT ${mpptSpecs.mpptMinV} V to ${mpptSpecs.mpptMaxV} V (max ${mpptSpecs.maxDcVoltageV} V)`
        : `${sizing.inverter.product.mpptCount} MPPT input(s) on ${sizing.inverter.product.brand} ${sizing.inverter.product.model}`,
      note: `Checks string operating and open-circuit voltage against ${sizing.inverter.product.brand} ${sizing.inverter.product.model} (${sizing.inverter.units} x ${sizing.inverter.product.ratedAcKw} kW).`,
    },
  ];

  if (sizing.battery.product) {
    steps.push({
      step: "04",
      title: "Battery backup & topology",
      formula: `${draft.essentialLoadKw.toFixed(1)} kW essential x ${draft.backupHours.toFixed(1)} h = ${(draft.essentialLoadKw * draft.backupHours).toFixed(1)} kWh target`,
      result: `${sizing.battery.nameplateKwh.toFixed(1)} kWh nameplate (${sizing.battery.usableKwh.toFixed(1)} kWh usable)`,
      note: `${sizing.battery.modules} x ${sizing.battery.product.model} (${sizing.battery.banks} bank(s) x ${sizing.battery.modulesPerBank} in series, ${sizing.battery.bankVoltageV.toFixed(0)} V bus).`,
    });
  } else {
    steps.push({
      step: "04",
      title: "Battery backup",
      formula: "Daytime solar / grid-tied configuration (0 battery modules)",
      result: "No battery bank",
      note: "Set backup hours and essential load in Panel A or switch architecture to Hybrid to include storage.",
    });
  }

  steps.push({
    step: "05",
    title: "Turnkey cost & VAT",
    formula: `KES ${Math.round(sizing.cost.preVat).toLocaleString("en-KE")} pre-VAT + KES ${Math.round(sizing.cost.vat).toLocaleString("en-KE")} (16% VAT)`,
    result: `KES ${Math.round(sizing.cost.total).toLocaleString("en-KE")}${perKwp ? ` (KES ${perKwp.toLocaleString("en-KE")}/kWp)` : ""}`,
    note: "Includes solar modules, inverter(s), battery rack, cabling, protection switchgear, mounting, transport and 10% installation labour.",
  });

  return steps;
}

export interface PinnedStudioScenario {
  id: string;
  label: string;
  createdAt: string;
  dailyKwh: number;
  peakKw: number;
  pvKwp: number;
  panelCount: number;
  batteryKwh: number;
  inverterKw: number;
  totalCostMajor: number;
  savingsYear1Minor: number | null;
  paybackYears: number | null;
  npvMinor: number | null;
  grade: string | null;
  draft: PlanDraft;
  load: StudioLoad;
}

export function pinStudioScenario(
  current: readonly PinnedStudioScenario[],
  entry: Omit<PinnedStudioScenario, "id" | "createdAt">,
  maxCount = 4,
): PinnedStudioScenario[] {
  const nextItem: PinnedStudioScenario = {
    ...entry,
    id: `scn-${Date.now()}-${current.length + 1}`,
    createdAt: new Date().toISOString(),
  };
  return [...current, nextItem].slice(-maxCount);
}

export function removePinnedScenario(
  current: readonly PinnedStudioScenario[],
  id: string,
): PinnedStudioScenario[] {
  return current.filter(item => item.id !== id);
}
