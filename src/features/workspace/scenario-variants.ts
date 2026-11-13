import type { PlanDraft } from "./plan-draft";

export interface ScenarioVariantSpec {
  key: "grid-tied" | "balanced-hybrid" | "high-autonomy";
  label: string;
  name: string;
  draft: PlanDraft;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function scaleCapexIfManual(baseDraft: PlanDraft, pvScale: number, batteryDeltaRatio: number): number {
  if (baseDraft.autoCost && baseDraft.countryCode === "KE") {
    return baseDraft.capexMajor;
  }
  const baseCapex = Math.max(0, baseDraft.capexMajor);
  if (baseCapex === 0) return 0;
  const pvPart = baseCapex * 0.65 * pvScale;
  const batteryPart = baseCapex * 0.35 * Math.max(0, 1 + batteryDeltaRatio);
  return Math.round(pvPart + batteryPart);
}

/**
 * Generates three distinct engineering design options from a base scenario draft:
 * 1) Grid-Tied (Lowest Capex)
 * 2) Balanced Hybrid
 * 3) High-Autonomy Backup
 */
export function buildThreeScenarioDrafts(
  baseDraft: PlanDraft,
  baseName: string,
  suffix: string,
): ScenarioVariantSpec[] {
  const cleanName = baseName.replace(/\s+\[(Grid-Tied|Balanced Hybrid|High-Autonomy)\]$/i, "").slice(0, 140);
  const tag = suffix ? ` (${suffix})` : "";

  const basePv = Math.max(baseDraft.pvKwp, baseDraft.dailyLoadKwh > 0 ? round1(baseDraft.dailyLoadKwh / Math.max(3, baseDraft.peakSunHours)) : 5);
  const baseInverter = Math.max(baseDraft.inverterAcKw, baseDraft.peakLoadKw, round1(basePv / 1.25), 5);
  const baseBattery = baseDraft.batteryKwh > 0 ? baseDraft.batteryKwh : Math.max(10, round1(baseDraft.dailyLoadKwh * 0.4));
  const baseBatteryPower = Math.max(baseDraft.batteryPowerKw, baseDraft.essentialLoadKw, round1(baseInverter * 0.6), 3);

  const gridTiedDraft: PlanDraft = {
    ...baseDraft,
    architecture: baseDraft.gridAvailable ? "grid-tied" : baseDraft.architecture,
    backupHours: baseDraft.gridAvailable ? 0 : baseDraft.backupHours,
    pvKwp: round1(basePv),
    inverterAcKw: round1(baseInverter),
    batteryKwh: baseDraft.gridAvailable ? 0 : round1(baseBattery * 0.7),
    batteryPowerKw: baseDraft.gridAvailable ? 0 : round1(baseBatteryPower),
    reservePct: baseDraft.gridAvailable ? 0 : baseDraft.reservePct,
    selectedBatteryId: null,
    installedBatteryBanks: undefined,
    installedBatteryModulesPerBank: undefined,
    selectedInverterId: null,
    installedInverterUnits: undefined,
    selectedPanelId: null,
    installedPanelCount: undefined,
    installedPanelsPerString: undefined,
    capexMajor: scaleCapexIfManual(baseDraft, 1, baseDraft.gridAvailable ? -1 : -0.3),
  };

  const hybridDraft: PlanDraft = {
    ...baseDraft,
    architecture: "hybrid",
    backupHours: Math.max(4, Math.min(8, baseDraft.backupHours || 4)),
    pvKwp: round1(basePv),
    inverterAcKw: round1(baseInverter),
    batteryKwh: round1(baseBattery),
    batteryPowerKw: round1(baseBatteryPower),
    selectedBatteryId: null,
    installedBatteryBanks: undefined,
    installedBatteryModulesPerBank: undefined,
    selectedInverterId: null,
    installedInverterUnits: undefined,
    selectedPanelId: null,
    installedPanelCount: undefined,
    installedPanelsPerString: undefined,
    capexMajor: scaleCapexIfManual(baseDraft, 1, baseDraft.batteryKwh > 0 ? 0 : 0.35),
  };

  const highAutonomyDraft: PlanDraft = {
    ...baseDraft,
    architecture: "hybrid",
    backupHours: Math.max(12, Math.min(24, (baseDraft.backupHours || 4) * 2.5)),
    pvKwp: round1(basePv * 1.25),
    inverterAcKw: round1(baseInverter * 1.25),
    batteryKwh: round1(Math.max(baseBattery * 1.6, baseDraft.dailyLoadKwh * 0.85, 20)),
    batteryPowerKw: round1(Math.max(baseBatteryPower * 1.35, baseDraft.peakLoadKw)),
    selectedBatteryId: null,
    installedBatteryBanks: undefined,
    installedBatteryModulesPerBank: undefined,
    selectedInverterId: null,
    installedInverterUnits: undefined,
    selectedPanelId: null,
    installedPanelCount: undefined,
    installedPanelsPerString: undefined,
    capexMajor: scaleCapexIfManual(baseDraft, 1.25, 0.7),
  };

  return [
    {
      key: "grid-tied",
      label: "Grid-Tied (Lowest Capex)",
      name: `${cleanName} [Grid-Tied]${tag}`.slice(0, 200),
      draft: gridTiedDraft,
    },
    {
      key: "balanced-hybrid",
      label: "Balanced Hybrid",
      name: `${cleanName} [Balanced Hybrid]${tag}`.slice(0, 200),
      draft: hybridDraft,
    },
    {
      key: "high-autonomy",
      label: "High-Autonomy Backup",
      name: `${cleanName} [High-Autonomy]${tag}`.slice(0, 200),
      draft: highAutonomyDraft,
    },
  ];
}
