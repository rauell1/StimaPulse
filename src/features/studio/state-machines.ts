import type { BuildableSystem } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import {
  isBatteryOverridden,
  isInverterOverridden,
  isPanelOverridden,
  KENYA_AVERAGE_SOURCE,
  resetBatteryOverrides,
  resetInverterOverrides,
  resetPanelOverrides,
} from "./sheet-helpers";
import type { StudioRun } from "./simulation";

/**
 * Explicit State Machines for the Design Studio (UX + DX + AX).
 *
 * Replaces scattered boolean flags (`hudSized`, `running`, `stale`, `run !== null`,
 * `sizingError !== null`, `runError !== null`) and ad-hoc string checks with
 * deterministic, serializable discriminated unions that UI components, developers,
 * and AI agents (`data-machine-phase`) can inspect without ambiguity.
 */

export type StudioCalculationPhase =
  | "awaiting-power-use"
  | "sizing-invalid"
  | "calculating"
  | "simulation-failed"
  | "stale"
  | "ready-to-simulate"
  | "up-to-date";

export type StudioStatusPillTone = "idle" | "busy" | "error" | "ready";

export interface StudioCalculationState {
  phase: StudioCalculationPhase;
  pillState: StudioStatusPillTone;
  badgeLabel: string;
  ctaLabel: string;
  canSimulate: boolean;
  isUpToDate: boolean;
  hasUsableSizing: boolean;
  errorMessage: string | null;
}

export interface StudioCalculationInput {
  hudSized: boolean;
  sizing: BuildableSystem | null;
  sizingError: string | null;
  run: StudioRun | null;
  runError: string | null;
  running: boolean;
  stale: boolean;
  canRun: boolean;
}

export function resolveStudioCalculationState(input: StudioCalculationInput): StudioCalculationState {
  const { hudSized, sizing, sizingError, run, runError, running, stale, canRun } = input;

  if (!hudSized) {
    return {
      phase: "awaiting-power-use",
      pillState: "idle",
      badgeLabel: "After power use",
      ctaLabel: "Calculate results",
      canSimulate: false,
      isUpToDate: false,
      hasUsableSizing: false,
      errorMessage: null,
    };
  }

  if (sizingError || !sizing) {
    return {
      phase: "sizing-invalid",
      pillState: "error",
      badgeLabel: "Needs attention",
      ctaLabel: "Calculate results",
      canSimulate: false,
      isUpToDate: false,
      hasUsableSizing: false,
      errorMessage: sizingError ?? "These inputs cannot be sized.",
    };
  }

  if (running) {
    return {
      phase: "calculating",
      pillState: "busy",
      badgeLabel: "Updating...",
      ctaLabel: "Calculating...",
      canSimulate: false,
      isUpToDate: false,
      hasUsableSizing: true,
      errorMessage: null,
    };
  }

  if (runError) {
    return {
      phase: "simulation-failed",
      pillState: "error",
      badgeLabel: "Needs attention",
      ctaLabel: "Calculate again",
      canSimulate: canRun,
      isUpToDate: false,
      hasUsableSizing: true,
      errorMessage: runError,
    };
  }

  if (run && stale) {
    return {
      phase: "stale",
      pillState: "busy",
      badgeLabel: "Inputs changed",
      ctaLabel: "Calculate again",
      canSimulate: canRun,
      isUpToDate: false,
      hasUsableSizing: true,
      errorMessage: null,
    };
  }

  if (run && !stale) {
    return {
      phase: "up-to-date",
      pillState: "ready",
      badgeLabel: "Up to date",
      ctaLabel: "Calculate again",
      canSimulate: canRun,
      isUpToDate: true,
      hasUsableSizing: true,
      errorMessage: null,
    };
  }

  return {
    phase: "ready-to-simulate",
    pillState: "idle",
    badgeLabel: "Ready to calculate",
    ctaLabel: "Calculate results",
    canSimulate: canRun,
    isUpToDate: false,
    hasUsableSizing: true,
    errorMessage: null,
  };
}

export type StudioSunshinePhase =
  | "unconfirmed-default"
  | "loading-county"
  | "county-failed"
  | "confirmed-average"
  | "county-satellite"
  | "site-satellite"
  | "manual-override";

export interface StudioSunshineState {
  phase: StudioSunshinePhase;
  sourceLabel: string;
  statusText: string;
  isConfirmed: boolean;
  isLoading: boolean;
  countyName: string | null;
}

export function resolveStudioSunshineState(
  draft: Pick<PlanDraft, "solarSource">,
  countyStatus: { state: "loading" | "failed"; county: string } | null = null,
): StudioSunshineState {
  const defaultLabel = "Kenya national average (StimaPulse market climatology)";
  const source = draft.solarSource;

  if (countyStatus?.state === "loading") {
    return {
      phase: "loading-county",
      sourceLabel: source ?? defaultLabel,
      statusText: `Loading the satellite sunshine record for ${countyStatus.county} County...`,
      isConfirmed: false,
      isLoading: true,
      countyName: countyStatus.county,
    };
  }

  if (countyStatus?.state === "failed" && !source) {
    return {
      phase: "county-failed",
      sourceLabel: defaultLabel,
      statusText: `The satellite record for ${countyStatus.county} County could not be reached, so we use the Kenya average for now. You can enter values below.`,
      isConfirmed: false,
      isLoading: false,
      countyName: countyStatus.county,
    };
  }

  if (!source) {
    return {
      phase: "unconfirmed-default",
      sourceLabel: defaultLabel,
      statusText: `Using ${defaultLabel}.`,
      isConfirmed: false,
      isLoading: false,
      countyName: null,
    };
  }

  if (source === "user-input") {
    return {
      phase: "manual-override",
      sourceLabel: "user-input",
      statusText: "Using user-input.",
      isConfirmed: true,
      isLoading: false,
      countyName: null,
    };
  }

  if (source === KENYA_AVERAGE_SOURCE) {
    return {
      phase: "confirmed-average",
      sourceLabel: source,
      statusText: `Using ${source}.`,
      isConfirmed: true,
      isLoading: false,
      countyName: null,
    };
  }

  if (source.includes("County)")) {
    return {
      phase: "county-satellite",
      sourceLabel: source,
      statusText: `Using ${source}.`,
      isConfirmed: true,
      isLoading: false,
      countyName: null,
    };
  }

  return {
    phase: "site-satellite",
    sourceLabel: source,
    statusText: `Using ${source}.`,
    isConfirmed: true,
    isLoading: false,
    countyName: null,
  };
}

export type EquipmentOverrideMode = "all-automatic" | "partially-overridden" | "fully-overridden";

export interface SubsystemOverrideDescriptor {
  mode: "auto" | "override";
  badgeLabel: "Automatic" | "Overridden";
  overridden: boolean;
}

export interface EquipmentOverrideMachine {
  mode: EquipmentOverrideMode;
  overriddenCount: number;
  anyOverridden: boolean;
  inverter: SubsystemOverrideDescriptor;
  pv: SubsystemOverrideDescriptor;
  battery: SubsystemOverrideDescriptor;
}

function toDescriptor(overridden: boolean): SubsystemOverrideDescriptor {
  return {
    mode: overridden ? "override" : "auto",
    badgeLabel: overridden ? "Overridden" : "Automatic",
    overridden,
  };
}

export function resolveEquipmentOverrideMachine(draft: PlanDraft): EquipmentOverrideMachine {
  const inv = isInverterOverridden(draft);
  const pv = isPanelOverridden(draft);
  const bat = isBatteryOverridden(draft);
  const overriddenCount = Number(inv) + Number(pv) + Number(bat);
  const mode: EquipmentOverrideMode =
    overriddenCount === 0
      ? "all-automatic"
      : overriddenCount === 3
        ? "fully-overridden"
        : "partially-overridden";

  return {
    mode,
    overriddenCount,
    anyOverridden: overriddenCount > 0,
    inverter: toDescriptor(inv),
    pv: toDescriptor(pv),
    battery: toDescriptor(bat),
  };
}

export function resetAllEquipmentOverrides(): Partial<PlanDraft> {
  return {
    ...resetInverterOverrides(),
    ...resetPanelOverrides(),
    ...resetBatteryOverrides(),
  };
}
