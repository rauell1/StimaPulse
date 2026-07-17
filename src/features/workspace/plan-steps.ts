/**
 * The guided Plan workflow, as data. The stepper renders from this list;
 * Phase 3 attaches the preview engine and real inputs to each step.
 * `collects` describes what the step will capture — shown to the user so
 * the shell is honest about what exists versus what is coming.
 */

export interface PlanStep {
  slug: string;
  title: string;
  summary: string;
  collects: string[];
}

export const PLAN_STEPS: PlanStep[] = [
  {
    slug: "site",
    title: "Site & location",
    summary: "Where the system will live and which regional data applies.",
    collects: [
      "Site selection or creation",
      "Country and regional preset (versioned, with provenance)",
      "Coordinates and time zone",
    ],
  },
  {
    slug: "demand",
    title: "Demand & load profile",
    summary: "How much energy the site uses and when.",
    collects: [
      "Daily consumption or measured load profile",
      "Day/evening/night usage shape",
      "Critical loads for resilience",
    ],
  },
  {
    slug: "grid-tariff",
    title: "Grid & tariff",
    summary: "Grid availability, reliability, and what energy costs.",
    collects: [
      "Grid connection, import/export limits",
      "Tariff profile (preset or custom, versioned)",
      "Outage pattern for weak-grid sites",
    ],
  },
  {
    slug: "ev-charging",
    title: "EV charging",
    summary: "Charger fleet and session behavior, if any.",
    collects: [
      "Charger count and power",
      "Session energy, arrival and departure windows",
      "Charging flexibility",
    ],
  },
  {
    slug: "system",
    title: "System assumptions",
    summary: "Solar, storage, inverter, generator, and backup hardware.",
    collects: [
      "PV capacity, tilt, azimuth, losses",
      "Battery capacity, power, reserve",
      "Inverter and generator characteristics",
    ],
  },
  {
    slug: "simulate",
    title: "Simulation & sizing",
    summary: "Run the deterministic preview and explore sizing.",
    collects: [
      "Instant browser preview (non-authoritative)",
      "Suggested sizing with binding constraints",
      "Energy-balance and SOC behavior",
    ],
  },
  {
    slug: "financial",
    title: "Financial assumptions",
    summary: "Costs, discounting, and analysis horizon.",
    collects: [
      "Capex and O&M in the site's currency",
      "Discount rate, analysis years, escalation",
      "Replacement schedule",
    ],
  },
  {
    slug: "results",
    title: "Results & recommendation",
    summary: "Outcomes, warnings, and why the recommendation fits.",
    collects: [
      "Coverage, cost, resilience, and return",
      "Validation warnings and provenance",
      "Preview vs. authoritative distinction",
    ],
  },
  {
    slug: "save",
    title: "Save scenario",
    summary: "Name the scenario and keep a versioned record.",
    collects: [
      "Scenario name and status",
      "Versioned assumption set",
      "Immutable run snapshot",
    ],
  },
];
