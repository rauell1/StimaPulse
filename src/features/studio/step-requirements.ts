import { STUDIO_STEPS, type StudioStepId } from "./types";

/**
 * What each Studio step needs before the planner can move on. Every step
 * lists its essentials; Next stays closed until all of them are met, so a
 * finished design always accounts for the site, its power use, its sunshine,
 * a buildable system, today's prices and a calculated result.
 */

export interface StepRequirement {
  id: string;
  /** What to do, in plain words, e.g. "Name the project". */
  label: string;
  met: boolean;
}

export interface RequirementInput {
  projectName: string;
  /** A county was picked, or the drawn outline places the site in one. */
  hasCounty: boolean;
  dailyKwh: number;
  /** The sunshine record in use is named (county, site or confirmed average). */
  sunshineConfirmed: boolean;
  sunshineLoading: boolean;
  /** The system can be sized and has no failing equipment check. */
  systemBuildable: boolean;
  gridAvailable: boolean;
  electricityPrice: number;
  hasGenerator: boolean;
  dieselPrice: number;
  exportAllowed: boolean;
  exportPrice: number | null;
  /** The year has been simulated for the current inputs. */
  resultsCurrent: boolean;
}

export function stepRequirements(step: StudioStepId, input: RequirementInput): StepRequirement[] {
  switch (step) {
    case "project-setup":
      return [
        { id: "name", label: "Name the project", met: input.projectName.trim().length > 0 },
        { id: "county", label: "Choose the county, or draw the site on the map", met: input.hasCounty },
      ];
    case "load-profile":
      return [{ id: "power-use", label: "Set how much power the site uses in a day", met: input.dailyKwh > 0 }];
    case "solar-resource":
      return [{ id: "sunshine", label: input.sunshineLoading ? "Wait for the sunshine record to load" : "Load the sunshine record, or confirm the Kenya average", met: input.sunshineConfirmed && !input.sunshineLoading }];
    case "system-design":
      return [{ id: "system", label: "Change the inputs until the system can be built", met: input.systemBuildable }];
    case "financial-model":
      return [
        ...(input.gridAvailable ? [{ id: "electricity-price", label: "Enter the electricity price per kWh", met: input.electricityPrice > 0 }] : []),
        ...(input.hasGenerator ? [{ id: "diesel-price", label: "Enter the diesel price per litre", met: input.dieselPrice > 0 }] : []),
        ...(input.exportAllowed ? [{ id: "export-price", label: "Enter what is paid for power sold to the grid", met: (input.exportPrice ?? 0) > 0 }] : []),
      ];
    case "simulation":
      return [{ id: "results", label: "Calculate the results", met: input.resultsCurrent }];
    case "results":
      return [];
  }
}

export function missingRequirements(step: StudioStepId, input: RequirementInput): StepRequirement[] {
  return stepRequirements(step, input).filter(item => !item.met);
}

/**
 * The furthest step the planner may open: the first step with something
 * missing. Steps after it stay locked until it is complete.
 */
export function furthestReachableStep(input: RequirementInput): number {
  const blocked = STUDIO_STEPS.findIndex(item => missingRequirements(item.id, input).length > 0);
  return blocked === -1 ? STUDIO_STEPS.length - 1 : blocked;
}
