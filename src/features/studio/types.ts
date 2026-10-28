import type { LngLat, SiteSurface } from "./geo";

/**
 * Stages in plain words. `intro` is the one sentence each stage opens with;
 * engineering detail stays behind "details" toggles inside the stage.
 */
export const STUDIO_STEPS = [
  { id: "project-setup", label: "Your site", hint: "Draw the roof or land", intro: "Name the project, then click the corners of the roof or land on the map. We work out how many panels fit." },
  { id: "load-profile", label: "Power use", hint: "How much, and when", intro: "Pick the closest match to the site, then drag the bars to match how power is used through the day." },
  { id: "solar-resource", label: "Sunshine", hint: "How sunny the site is", intro: "We load the satellite sunshine record for the site's county automatically. Use the exact site's record if you have drawn it." },
  { id: "system-design", label: "Your system", hint: "Panels, battery, inverter", intro: "This is the system we suggest for the site. Change the basics here; engineering settings are under the details." },
  { id: "financial-model", label: "Prices", hint: "What power costs today", intro: "Enter what the site pays for electricity now, so we can work out the savings." },
  { id: "simulation", label: "Results", hint: "Savings and payback", intro: "We simulate every hour of a year to see what the system saves and how well it is designed." },
  { id: "results", label: "Drawing and quotes", hint: "Wiring diagram, supplier quotes", intro: "The wiring diagram for your electrician, the equipment list, and one click to ask suppliers for prices." },
] as const;

export type StudioStepId = (typeof STUDIO_STEPS)[number]["id"];

export interface StudioSite {
  projectName: string;
  siteName: string;
  /** County picked in step 1; absent or null means "work it out from the outline". */
  countySlug?: string | null;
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
