/**
 * Shared glossary for StimaPulse concepts, technical terms, and depth levels.
 *
 * Terms and definitions are user-facing, concise plain-English explanations.
 * Constants and numbers come from domain sizing defaults and Kenyan market data.
 *
 * Note: Prohibited dashes rule applies (no em-dashes or en-dashes).
 */

export type DepthLevel = 1 | 2 | 3;

export interface LevelDefinition {
  readonly id: DepthLevel;
  /** Canonical name to show users. */
  readonly name: string;
  /** One-line plain-language summary of what the level is. */
  readonly description: string;
  /** Explanatory note or caveat shown on screens of this level. */
  readonly note: string;
  /** Primary call to action to advance to the next depth level. */
  readonly nextStepLabel?: string;
  /** Label for payback to distinguish estimates from full calculations. */
  readonly paybackLabel: string;
  /** Whether results at this level are persisted to database. */
  readonly saved: boolean;
  /** Whether running this level counts against the monthly calculation allowance. */
  readonly usesMonthlyAllowance: boolean;
}

export const LEVELS: Readonly<Record<DepthLevel, LevelDefinition>> = {
  1: {
    id: 1,
    name: "Quick estimate",
    description: "Three questions (system size, backup hours, electricity price). One-sentence answer: system, price, payback.",
    note: "Estimate only. Not saved and not a final price. Run a full assessment for a proposal.",
    nextStepLabel: "See the full quote",
    paybackLabel: "Estimated payback",
    saved: false,
    usesMonthlyAllowance: false,
  },
  2: {
    id: 2,
    name: "Quick quote",
    description: "One screen for installers: exact equipment, engineering checks, bill of materials, cables, quick payback.",
    note: "Estimate only. Not saved and not a final price. Run a full assessment for a proposal.",
    nextStepLabel: "Continue to full assessment",
    paybackLabel: "Estimated payback",
    saved: false,
    usesMonthlyAllowance: false,
  },
  3: {
    id: 3,
    name: "Full assessment",
    description: "Saved, versioned, hourly calculation of the site, giving the proposal and report. Includes Simulation for testing changes.",
    note: "Calculated hour by hour for your site. Saved and versioned. This is what proposals and reports use.",
    paybackLabel: "Calculated payback",
    saved: true,
    usesMonthlyAllowance: true,
  },
} as const;

export function getLevelInfo(level: DepthLevel): LevelDefinition {
  return LEVELS[level];
}

export const LEVEL_3_STEP_BACK = {
  prompt: "Need a quick number first? Try the Quick estimate",
  href: "/workspace#quick-estimate",
} as const;

export const SIMULATION_HEADER = {
  title: "Simulation: test a change without saving. Part of the full assessment.",
  buttonLabel: "Try an idea",
} as const;

export interface GlossaryTerm {
  readonly term: string;
  readonly shortHint: string;
  readonly explanation: string;
}

export const GLOSSARY: Readonly<Record<string, GlossaryTerm>> = {
  kwp: {
    term: "kWp",
    shortHint: "solar panel capacity",
    explanation: "Kilowatt peak: maximum solar panel power under standard test conditions.",
  },
  dcAcRatio: {
    term: "DC/AC ratio",
    shortHint: "panels compared with the inverter, usually 1.2 to 1.3",
    explanation: "Total panel wattage divided by inverter capacity. Usually 1.2 to 1.3 so the inverter runs at high efficiency throughout the day.",
  },
  depthOfDischarge: {
    term: "Depth of discharge",
    shortHint: "how much of the battery is used, 90% for lithium",
    explanation: "How much usable energy is drawn from the battery before stopping to protect battery life. 90% for lithium iron phosphate.",
  },
  specificYield: {
    term: "Specific yield",
    shortHint: "kWh each kWp of panels makes per day, about 4.3 in Kenya",
    explanation: "How many kilowatt-hours of electricity each kilowatt-peak of panels produces per day, roughly 4.3 in Kenya.",
  },
  irr: {
    term: "IRR",
    shortHint: "internal rate of return, the annual return on your investment",
    explanation: "Internal rate of return: the annual return on your investment compared to buying utility power.",
  },
  mppt: {
    term: "MPPT",
    shortHint: "matches panel voltage to the inverter",
    explanation: "Maximum power point tracker: electronic tracker that matches panel string voltage to the inverter to maximize power.",
  },
  voc: {
    term: "Voc",
    shortHint: "open-circuit voltage, the highest voltage panels reach when cold",
    explanation: "Open-circuit voltage: maximum voltage panels produce with no load connected, highest on cold mornings.",
  },
  spd: {
    term: "SPD",
    shortHint: "protects equipment from lightning and spikes",
    explanation: "Surge protection device: protects sensitive electronics from lightning strikes and grid voltage spikes.",
  },
  ats: {
    term: "ATS",
    shortHint: "switches between grid and backup power",
    explanation: "Automatic transfer switch: automatically switches power between grid and backup during an outage.",
  },
  bdu: {
    term: "BDU",
    shortHint: "battery disconnect or management unit, controls battery strings",
    explanation: "Battery disconnect unit: controls and protects high-voltage battery module strings.",
  },
  kwhVsKw: {
    term: "kWh vs kW",
    shortHint: "kW is power right now, kWh is energy used over time",
    explanation: "kW is power right now, while kWh is total energy used or stored over time.",
  },
  kw: {
    term: "kW",
    shortHint: "power right now",
    explanation: "Kilowatt: power being used or generated at this moment.",
  },
  kwh: {
    term: "kWh",
    shortHint: "energy used over time",
    explanation: "Kilowatt-hour: total energy used or stored over time.",
  },
  tariff: {
    term: "Tariff",
    shortHint: "the price and rules your power utility charges for electricity",
    explanation: "The price and billing structure charged by the electric utility.",
  },
  export: {
    term: "Export",
    shortHint: "sending excess solar power back to the grid",
    explanation: "Sending excess solar power back to the grid when site demand and batteries are satisfied.",
  },
  selfConsumption: {
    term: "Self-consumption",
    shortHint: "solar electricity used directly on site",
    explanation: "Solar electricity consumed directly on site rather than exported or curtailed.",
  },
  payback: {
    term: "Payback",
    shortHint: "years until energy savings repay the system cost",
    explanation: "Number of years until cumulative electricity savings equal the installed system cost.",
  },
  degradation: {
    term: "Degradation",
    shortHint: "gradual loss of capacity over years",
    explanation: "Gradual reduction in panel solar generation or battery capacity over years of operation.",
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

export function getGlossaryTerm(key: GlossaryKey): GlossaryTerm {
  return GLOSSARY[key];
}

export function getGlossaryHint(key: GlossaryKey): string {
  return GLOSSARY[key]?.shortHint ?? "";
}
