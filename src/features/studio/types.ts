import type { LngLat, SiteSurface } from "./geo";

export const STUDIO_STEPS = [
  { id: "project-setup", label: "Project setup", hint: "Outline the roof or ground area" },
  { id: "load-profile", label: "Load profile", hint: "Hourly demand and EV charging" },
  { id: "solar-resource", label: "Solar resource", hint: "Monthly sunshine at the site" },
  { id: "system-design", label: "System design", hint: "Architecture and equipment rules" },
  { id: "financial-model", label: "Financial model", hint: "Tariff, capex and finance" },
  { id: "simulation", label: "Simulation", hint: "8,760-hour dispatch" },
  { id: "results", label: "Results and SLD", hint: "Diagram, BOM and supplier tender" },
] as const;

export type StudioStepId = (typeof STUDIO_STEPS)[number]["id"];

export interface StudioSite {
  projectName: string;
  siteName: string;
  surface: SiteSurface;
  /** Outline vertices in drawing order; the ring closes implicitly. */
  ring: LngLat[];
}

export interface StudioLoad {
  presetId: LoadPresetId;
  /** Present-day site demand, kW for each hour 0-23. */
  kwByHour: number[];
  growthPctPerYear: number;
  /** Years of demand growth the design must already cover (0 = size for today). */
  designYears: number;
}

export type LoadPresetId =
  | "residential"
  | "commercial"
  | "health-clinic"
  | "school"
  | "agro-processing"
  | "ev-depot"
  | "custom";
