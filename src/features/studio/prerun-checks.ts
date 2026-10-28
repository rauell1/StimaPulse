import type { BuildableSystem } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import type { County } from "./county-sunshine";
import type { AreaCapacity } from "./geo";
import type { StudioStepId } from "./types";

/**
 * The checklist shown before the year is simulated, one line per earlier
 * step, so the planner sees at a glance that everything is in place and can
 * jump back to anything that is not. "missing" blocks the calculation;
 * "check" lets it run but says what the result will lack.
 */

export type PrerunState = "ready" | "check" | "missing";

export interface PrerunCheck {
  id: string;
  step: StudioStepId;
  label: string;
  detail: string;
  state: PrerunState;
}

export interface PrerunInput {
  county: County | null;
  capacity: AreaCapacity | null;
  dailyKwh: number;
  peakKw: number;
  evChargers: number;
  draft: PlanDraft;
  sizing: BuildableSystem | null;
  sizingError: string | null;
}

const fmt = (value: number, digits = 0) => value.toLocaleString("en-KE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function prerunChecks(input: PrerunInput): PrerunCheck[] {
  const { county, capacity, dailyKwh, peakKw, evChargers, draft, sizing, sizingError } = input;
  const checks: PrerunCheck[] = [];

  checks.push({
    id: "site",
    step: "project-setup",
    label: "Site",
    state: county || capacity ? "ready" : "check",
    detail: [county ? `${county.name} County` : "No county chosen", capacity ? `room for ${fmt(capacity.maxKwp, 1)} kW of panels` : "no outline drawn, sized from power use"].join(", "),
  });

  checks.push({
    id: "power-use",
    step: "load-profile",
    label: "Power use",
    state: dailyKwh > 0 ? "ready" : "missing",
    detail: dailyKwh > 0 ? `${fmt(dailyKwh, 1)} kWh a day, peak ${fmt(peakKw, 1)} kW${evChargers > 0 ? `, ${evChargers} EV chargers` : ""}` : "Add some demand to the day.",
  });

  checks.push({
    id: "sunshine",
    step: "solar-resource",
    label: "Sunshine",
    state: draft.solarSource ? "ready" : "check",
    detail: draft.solarSource ?? "Kenya national average. Choose a county for a local record.",
  });

  checks.push({
    id: "system",
    step: "system-design",
    label: "System",
    state: sizing ? (sizing.equipmentCompatibility?.some(item => item.status === "fail") ? "missing" : "ready") : "missing",
    detail: sizing
      ? `${sizing.pv.panelCount} panels (${fmt(sizing.pv.actualKwp, 1)} kW), ${fmt(sizing.inverter.acKw)} kW inverter${sizing.battery.product ? `, ${fmt(sizing.battery.nameplateKwh, 1)} kWh battery` : ", no battery"}`
      : sizingError ?? "The system cannot be sized from these inputs.",
  });

  checks.push({
    id: "prices",
    step: "financial-model",
    label: "Electricity price",
    state: draft.offPeakPriceMajor > 0 ? "ready" : "check",
    detail: draft.offPeakPriceMajor > 0
      ? `KES ${fmt(draft.offPeakPriceMajor, 2)} per kWh${draft.peakPriceMajor > draft.offPeakPriceMajor ? `, KES ${fmt(draft.peakPriceMajor, 2)} at peak` : ""}`
      : "Not entered, so savings and payback cannot be worked out.",
  });

  return checks;
}

export function readyToRun(checks: readonly PrerunCheck[]): boolean {
  return checks.every(check => check.state !== "missing");
}
