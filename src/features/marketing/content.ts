/**
 * Landing-page content and DEMONSTRATION FIXTURES.
 *
 * Every figure in `demoDecision` is illustrative marketing copy - none of it
 * comes from a calculation engine, and none of it may be reused as an
 * engineering default. Real results come from versioned server runs that
 * record their inputs (see V2_BLUEPRINT.md engineering rules).
 */

export const journey = [
  {
    index: "01",
    title: "Describe the site",
    text: "Capture location, demand, utility tariff, resilience needs, and charging plans.",
  },
  {
    index: "02",
    title: "Shape the system",
    text: "Size solar, storage, inverter, generator, and EV charging assets around the site.",
  },
  {
    index: "03",
    title: "Simulate performance",
    text: "See hourly and multi-day energy flows, constraints, grid reliance, and battery operation.",
  },
  {
    index: "04",
    title: "Make the decision",
    text: "Compare scenarios, review commercial outcomes, and export a report or client proposal.",
  },
] as const;

export const productAreas = [
  {
    label: "Overview",
    title: "Know what needs attention next.",
    text: "See sites, scenarios, calculation runs, saved reports, and the next recommended action in one place.",
  },
  {
    label: "Plan",
    title: "Turn site needs into a system.",
    text: "Walk through a guided plan that keeps technical inputs connected to the decision they support.",
  },
  {
    label: "Simulate",
    title: "See how the system behaves.",
    text: "Inspect demand, solar, storage, grid, and EV charging across the day and through changing weather.",
  },
  {
    label: "Projects",
    title: "Compare, report, and return.",
    text: "Save scenarios, compare alternatives, revisit immutable runs, and produce engineering or client-ready outputs.",
  },
  {
    label: "Assistant",
    title: "Ask about the result, not a generic model.",
    text: "Get grounded explanations of solar, storage, EV charging, and the results saved in SafariCharge.",
  },
] as const;

export const useCases = [
  {
    title: "Installers and EPC teams",
    text: "Move from early site conversations to a defensible system concept and client proposal.",
  },
  {
    title: "Energy consultants",
    text: "Compare technical and commercial options without losing the assumptions behind each result.",
  },
  {
    title: "Commercial site owners",
    text: "Understand what solar, storage, and charging could change before commissioning detailed design.",
  },
  {
    title: "EV charging planners",
    text: "Test charging schedules alongside site demand, solar production, storage, and grid constraints.",
  },
] as const;

export const trustPoints = [
  "Explicit site, tariff, equipment, and operating assumptions",
  "Sourced solar-resource inputs and recorded dataset versions",
  "Deterministic, versioned runs that remain available for review",
  "Clear warnings when information is missing or a constraint is reached",
] as const;

export const faqs = [
  {
    question: "What can I plan in SafariCharge?",
    answer:
      "SafariCharge helps you plan solar PV, battery storage, inverter capacity, generators, site demand, and EV charging as one connected energy system.",
  },
  {
    question: "Do I need an account?",
    answer:
      "You can understand the product from this page. New registrations are temporarily paused while SafariCharge prepares for rollout. Join the waitlist for access updates; existing members can still sign in.",
  },
  {
    question: "What do I need to get started?",
    answer:
      "A location and a reasonable view of site electricity use are enough to begin. Tariffs, equipment details, resilience targets, and EV schedules make the assessment more specific.",
  },
  {
    question: "What outputs can I create?",
    answer:
      "Saved runs can produce an engineering report, a client-facing proposal, and a raw data export. Scenarios can also be compared side by side.",
  },
  {
    question: "Is this a final engineering design?",
    answer:
      "No. SafariCharge supports early planning and option assessment. Final equipment selection and installation design still require a qualified professional, site survey, and local standards review.",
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
