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
    title: "Tell us about your business",
    text: "Enter your location, monthly energy bill, and whether you want lower costs, backup power, or EV charging.",
  },
  {
    index: "02",
    title: "Compare your choices",
    text: "See how different solar and battery options could change your bill, backup time, and upfront cost.",
  },
  {
    index: "03",
    title: "Take away a clear report",
    text: "Get the likely cost, monthly saving, time to recover your investment, and questions to ask an installer.",
  },
] as const;

export const useCases = [
  {
    title: "Business owners",
    text: "Understand likely savings before asking an installer for a quote.",
  },
  {
    title: "Hotels and hospitality",
    text: "Compare lower electricity costs with reliable backup power for guests.",
  },
  {
    title: "Property and facilities managers",
    text: "See the likely cost and saving before asking a board to approve the project.",
  },
  {
    title: "Fleet and transport operators",
    text: "Check what vehicle charging could add to your electricity use and costs.",
  },
] as const;

export const trustPoints = [
  "See every detail used to create your estimate",
  "Use sunlight information for your actual location",
  "Save and share results when you need them",
  "Get a clear warning when more information is needed",
] as const;

export const faqs = [
  {
    question: "Do I need technical knowledge to use this?",
    answer:
      "No. If you know your rough monthly electricity bill and your location, you can get useful results. SafariCharge handles the engineering calculations so you see outcomes, not equations.",
  },
  {
    question: "How accurate are the results?",
    answer:
      "SafariCharge uses sunlight information for your location and the details you provide. It shows the information behind every estimate, so you can check and correct it. A site visit is still needed before installation.",
  },
  {
    question: "What can I do with the report?",
    answer:
      "Share it with an installer when asking for quotes, use it to explain the project to a board or bank, or compare it with proposals you have already received.",
  },
  {
    question: "Why not just ask an installer?",
    answer:
      "An installer can design and install the final system. SafariCharge helps you prepare first, understand the likely costs and savings, and know which questions to ask.",
  },
  {
    question: "Is this a final engineering design?",
    answer:
      "No. SafariCharge gives you a clear, well-reasoned starting point for your energy project. A qualified installer still needs to carry out a site survey and produce the final system design.",
  },
] as const;

/** Illustrative sample report - not a calculated result. */
export const sampleReport = {
  label: "Illustrative example",
  business: "Halisi Hotel",
  location: "Naivasha, Kenya",
  system: { solarKwp: "32", storageKwh: "64" },
  metrics: [
    { name: "Monthly saving", value: "KES 92,000" },
    { name: "Bill reduction", value: "63%" },
    { name: "Power made on site", value: "79%" },
    { name: "Cost recovered in", value: "4.8 yr" },
  ],
  assumptions: [
    "Monthly electricity bill: KES 145,000",
    "Sunlight information for Naivasha",
    "Diesel price: KES 180 per litre",
    "Kenya Power electricity prices",
    "Typical equipment prices in East Africa",
  ],
  recommendation:
    "Switch high-draw equipment such as laundry and kitchen cooling to run between 9am and 3pm. This captures peak solar output and cuts evening grid costs significantly.",
} as const;

/** Illustrative example only - not a calculated result. */
export const demoDecision = {
  label: "Illustrative example",
  solarKwp: "48",
  storageKwh: "92",
  stats: [
    { name: "Bill reduction", value: "67%" },
    { name: "Power made on site", value: "84%" },
    { name: "Cost recovered in", value: "5.8 yr" },
  ],
  nextBestAction: "Run high-power equipment earlier in the day to make the most of free solar energy and cut evening grid costs.",
} as const;
