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
import type { StudioStepId } from "./types";

export type WorkflowStageId =
  | "site-demand"
  | "solar-resource"
  | "system-design"
  | "tariffs-quotation"
  | "simulation-sld";

export type SizingSheetTab =
  | WorkflowStageId
  | "all"
  | "system"
  | "financials"
  | "simulation";

export function stepToSheetTab(step: StudioStepId): SizingSheetTab {
  if (step === "project-setup" || step === "load-profile") return "site-demand";
  if (step === "solar-resource") return "solar-resource";
  if (step === "system-design") return "system-design";
  if (step === "financial-model") return "tariffs-quotation";
  if (step === "simulation" || step === "results") return "simulation-sld";
  return "site-demand";
}

export function sheetTabToStep(tab: SizingSheetTab, currentStep: StudioStepId): StudioStepId {
  if (tab === "site-demand") {
    return currentStep === "project-setup" || currentStep === "load-profile"
      ? currentStep
      : "project-setup";
  }
  if (tab === "solar-resource") return "solar-resource";
  if (tab === "system-design" || tab === "system") return "system-design";
  if (tab === "tariffs-quotation" || tab === "financials") return "financial-model";
  if (tab === "simulation-sld" || tab === "simulation") {
    return currentStep === "results" ? "results" : "simulation";
  }
  return currentStep;
}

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

export type ParameterStatusTone = "ready" | "check" | "missing";

export interface ParameterStatusItem {
  id: string;
  letter: string;
  label: string;
  status: ParameterStatusTone;
  badge: string;
  detail: string;
}

export interface SheetParameterStatusMap {
  a: ParameterStatusItem;
  b: ParameterStatusItem;
  c: ParameterStatusItem;
  d: ParameterStatusItem;
  e: ParameterStatusItem;
  f: ParameterStatusItem;
  g: ParameterStatusItem;
  allReady: boolean;
  actionRequired: string | null;
}

export function resolveSheetParameterStatus(input: {
  countyName: string | null;
  dailyKwh: number;
  sunshine: StudioSunshineState;
  sizing: BuildableSystem | null;
  sizingError: string | null;
  draft: PlanDraft;
  calculation: StudioCalculationState;
  pinnedCount: number;
}): SheetParameterStatusMap {
  const { countyName, dailyKwh, sunshine, sizing, sizingError, draft, calculation, pinnedCount } = input;

  const a: ParameterStatusItem =
    dailyKwh > 0 && countyName
      ? { id: "sheet-panel-a", letter: "A", label: "Site & power use", status: "ready", badge: `${dailyKwh.toFixed(0)} kWh/d`, detail: `${countyName} County` }
      : dailyKwh > 0
        ? { id: "sheet-panel-a", letter: "A", label: "Site & power use", status: "check", badge: `${dailyKwh.toFixed(0)} kWh/d`, detail: "No county selected" }
        : countyName
          ? { id: "sheet-panel-a", letter: "A", label: "Site & power use", status: "missing", badge: "Needs load", detail: `${countyName} (0 kWh load)` }
          : { id: "sheet-panel-a", letter: "A", label: "Site & power use", status: "missing", badge: "Needs inputs", detail: "Set power use or site" };

  const b: ParameterStatusItem = sunshine.isLoading
    ? { id: "sheet-panel-b", letter: "B", label: "Sunshine", status: "check", badge: "Loading...", detail: "Fetching satellite data" }
    : sunshine.isConfirmed
      ? { id: "sheet-panel-b", letter: "B", label: "Sunshine", status: "ready", badge: "Confirmed", detail: sunshine.sourceLabel }
      : { id: "sheet-panel-b", letter: "B", label: "Sunshine", status: "check", badge: "National avg", detail: "Kenya market climatology" };

  const failedChecks = sizing?.equipmentCompatibility?.filter(item => item.status === "fail") ?? [];
  const c: ParameterStatusItem = sizing && !sizingError && failedChecks.length === 0
    ? { id: "sheet-panel-c", letter: "C", label: "Equipment", status: "ready", badge: `${sizing.pv.actualKwp.toFixed(1)} kWp`, detail: `${sizing.pv.panelCount} panels, ${sizing.inverter.acKw} kW AC` }
    : { id: "sheet-panel-c", letter: "C", label: "Equipment", status: "missing", badge: "Incompatible", detail: sizingError ?? "Cannot be sized" };

  const d: ParameterStatusItem = draft.offPeakPriceMajor > 0
    ? { id: "sheet-panel-d", letter: "D", label: "Tariff & money", status: "ready", badge: `KES ${draft.offPeakPriceMajor.toFixed(2)}`, detail: "Billed tariff rate" }
    : { id: "sheet-panel-d", letter: "D", label: "Tariff & money", status: "check", badge: "Needs tariff", detail: "Set tariff to work out payback" };

  const e: ParameterStatusItem = sizing
    ? { id: "sheet-panel-e", letter: "E", label: "Quotation & BOM", status: "ready", badge: `${sizing.bom.lineItems.length} items`, detail: "Turnkey cost & VAT" }
    : { id: "sheet-panel-e", letter: "E", label: "Quotation & BOM", status: "missing", badge: "Awaiting sizing", detail: "Bill of materials" };

  const f: ParameterStatusItem = {
    id: "sheet-panel-f",
    letter: "F",
    label: "Scenario notebook",
    status: "ready",
    badge: `${pinnedCount}/4 pinned`,
    detail: pinnedCount > 0 ? "Options ready to compare" : "Pin base case to compare",
  };

  const g: ParameterStatusItem = calculation.isUpToDate
    ? { id: "sheet-panel-g", letter: "G", label: "Simulation evidence", status: "ready", badge: "Simulated", detail: "8,760h energy balance & risk" }
    : calculation.phase === "calculating"
      ? { id: "sheet-panel-g", letter: "G", label: "Simulation evidence", status: "check", badge: "Updating...", detail: "Crunching 8,760 hours" }
      : { id: "sheet-panel-g", letter: "G", label: "Simulation evidence", status: "check", badge: "Ready", detail: "Click calculate results" };

  const items = [a, b, c, d, e, g];
  const missingItem = items.find(item => item.status === "missing");
  const checkItem = items.find(item => item.status === "check");

  const actionRequired = missingItem
    ? `Action needed in Panel ${missingItem.letter}: ${missingItem.detail}`
    : checkItem && checkItem.id === "sheet-panel-d"
      ? "Enter electricity price in Panel D to work out bill savings and payback."
      : null;

  return {
    a,
    b,
    c,
    d,
    e,
    f,
    g,
    allReady: items.every(item => item.status === "ready"),
    actionRequired,
  };
}

