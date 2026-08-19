/**
 * The guided Plan workflow, as data. The stepper renders from this list;
 * Phase 3 attaches the preview engine and real inputs to each step.
 * `collects` describes what the step will capture - shown to the user so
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
    title: "Energy needs",
    summary: "How much power the site uses and what must stay on.",
    collects: [
      "Daily consumption or measured load profile",
      "Peak running load",
      "Essential load and backup duration",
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
    title: "Recommended system",
    summary: "A buildable configuration selected from your essential inputs.",
    collects: [
      "Automatic PV, inverter, and battery selection",
      "Compatibility, cable, and cost checks",
      "Optional engineering overrides",
    ],
  },
  {
    slug: "results",
    title: "Recommendation",
    summary: "See the expected performance, resilience, cost, and reasons behind the option.",
    collects: [
      "Coverage, cost, resilience, and return",
      "Validation warnings and provenance",
      "Assumptions and confidence notes",
    ],
  },
  {
    slug: "simulation",
    title: "Simulation Lab",
    summary: "Interact with your system's design and explore power flows.",
    collects: [
      "Open temporary simulation",
      "Tweak panel count, battery size",
      "View detailed daily operations"
    ],
  },
  {
    slug: "save",
    title: "Save project option",
    summary: "Name this option and keep it with the project.",
    collects: [
      "Client-friendly option name",
      "Saved assumptions",
      "Reproducible assessment result",
    ],
  },
];
