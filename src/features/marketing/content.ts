/**
 * Landing-page content and DEMONSTRATION FIXTURES.
 *
 * Every figure in `demoDecision` is illustrative marketing copy - none of it
 * comes from a calculation engine, and none of it may be reused as an
 * engineering default. Real results come from versioned server runs that
 * record their inputs (see V2_BLUEPRINT.md engineering rules).
 */

export const problemPoints = [
  {
    title: "The bill keeps rising",
    text: "Grid tariffs increase every year. Diesel spikes with fuel prices. Most businesses absorb the cost month after month without knowing how much of it is avoidable.",
  },
  {
    title: "Installers have all the numbers",
    text: "A contractor knows what a system costs, what it saves, and how much margin to build in. Their customer usually walks in knowing none of those things.",
  },
  {
    title: "A wrong decision is expensive",
    text: "An oversized system wastes capital. An undersized one leaves money on the table. Without independent numbers, you cannot tell which you are being sold.",
  },
] as const;

export const journey = [
  {
    index: "01",
    title: "Share your site details",
    text: "Tell us your location, rough electricity usage, and what you want: lower bills, backup power, or EV charging.",
  },
  {
    index: "02",
    title: "See your system options",
    text: "Get a clear picture of what solar panels, batteries, and charging equipment would suit your site and goals.",
  },
  {
    index: "03",
    title: "Understand the financial picture",
    text: "See projected costs, savings, bill reduction, and how long the system takes to pay for itself.",
  },
  {
    index: "04",
    title: "Get a report you can act on",
    text: "Walk away with a clear summary ready to share with a contractor, your board, or your bank.",
  },
] as const;

export const productAreas = [
  {
    label: "Overview",
    title: "See your project status at a glance.",
    text: "Your site, key numbers, and the next step to take, all in one place.",
  },
  {
    label: "Describe your site",
    title: "Answer plain questions, get a real picture.",
    text: "Tell us your location, usage, and goals. No engineering knowledge needed.",
  },
  {
    label: "Watch it work",
    title: "See how your system handles a real day.",
    text: "Morning peaks, cloudy afternoons, evening demand, all shown before you commit.",
  },
  {
    label: "Compare options",
    title: "Put scenarios side by side.",
    text: "Spot the real difference in cost, savings, and reliability at a glance.",
  },
  {
    label: "Get answers",
    title: "Ask about your results in plain language.",
    text: "The assistant answers based on your actual project, not generic information.",
  },
] as const;

export const useCases = [
  {
    title: "Business owners",
    text: "Get a clear picture of what solar and storage would actually save you each month, before you talk to a single contractor.",
  },
  {
    title: "Hotels and hospitality",
    text: "Keep guests comfortable through outages and cut fuel costs. Works for lodges and hotels across Kenya, Tanzania, Uganda, and beyond.",
  },
  {
    title: "Property and facilities managers",
    text: "See the real impact on operating costs before signing off on capital spend. Numbers you can put in front of a board.",
  },
  {
    title: "Fleet and transport operators",
    text: "Plan EV charging around your existing supply so you avoid demand spikes, grid upgrades, or expensive surprises.",
  },
] as const;

export const trustPoints = [
  "All numbers come with their assumptions shown, no hidden figures",
  "Solar data sourced from real satellite measurements for your location",
  "Results are saved and available to review, share, or audit at any time",
  "Honest flags when more site information is needed for a reliable result",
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
      "Results are based on real solar data for your location and the assumptions you provide. Every number comes with its inputs shown, so you can see exactly what went into it and judge the confidence level yourself.",
  },
  {
    question: "What can I do with the report?",
    answer:
      "Share it with installers to get more accurate quotes, present it to your board or bank to support a funding decision, or use it to compare contractor proposals against an independent estimate.",
  },
  {
    question: "Why not just ask an installer?",
    answer:
      "When you go to an installer without your own numbers, they control the conversation. They decide the system size, the components, and how much margin to add. SafariCharge gives you an independent baseline first, so you know what the right system looks like, what it should cost, and what questions to ask. That makes you a much harder customer to oversell.",
  },
  {
    question: "Is this a final engineering design?",
    answer:
      "No. SafariCharge gives you a clear, well-reasoned starting point for your energy project. A qualified installer still needs to carry out a site survey and produce the final system design.",
  },
] as const;

export const countries = [
  "Kenya",
  "Tanzania",
  "Uganda",
  "Nigeria",
  "Ghana",
  "South Africa",
  "Rwanda",
  "Zambia",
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
    { name: "Grid independence", value: "79%" },
    { name: "Est. payback", value: "4.8 yr" },
  ],
  assumptions: [
    "Monthly electricity bill: KES 145,000",
    "Location irradiance: 5.8 kWh/m2/day (Naivasha)",
    "Diesel backup rate: KES 180/litre",
    "Tariff: Kenya Power time-of-use (EPRA 2024)",
    "Equipment pricing: East Africa market rates",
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
    { name: "Grid independence", value: "84%" },
    { name: "Est. payback", value: "5.8 yr" },
  ],
  nextBestAction: "Run high-power equipment earlier in the day to make the most of free solar energy and cut evening grid costs.",
} as const;
