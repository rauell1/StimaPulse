/**
 * Landing-page content and DEMONSTRATION FIXTURES.
 *
 * Every figure in `demoDecision` is illustrative marketing copy - none of it
 * comes from a calculation engine, and none of it may be reused as an
 * engineering default. Real results must come from versioned server runs
 * that record their inputs (see V2_BLUEPRINT.md engineering rules).
 */

export const outcomes = [
  { value: "3", label: "clear steps", detail: "Site → System → Decision" },
  { value: "1", label: "shared model", detail: "One source of engineering truth" },
  { value: "0", label: "vendor lock-in", detail: "Useful before cloud setup" },
] as const;

export const flow = [
  {
    index: "01",
    title: "Describe the site",
    text: "Location, demand, utility tariff, and resilience needs.",
  },
  {
    index: "02",
    title: "Shape the system",
    text: "PV, storage, inverter, generator, and charging assets.",
  },
  {
    index: "03",
    title: "Make the decision",
    text: "Compare cost, coverage, resilience, and return.",
  },
] as const;

/** Illustrative example only - not a calculated result. */
export const demoDecision = {
  label: "Illustrative example",
  solarKwp: "48",
  storageKwh: "92",
  stats: [
    { name: "Energy coverage", value: "84%" },
    { name: "Grid reduction", value: "67%" },
    { name: "Est. payback", value: "5.8 yr" },
  ],
  nextBestAction: "Shift 18 kWh of evening demand into the solar window.",
} as const;
