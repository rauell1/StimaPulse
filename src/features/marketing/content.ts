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
    title: "Share your site details",
    text: "Tell us your location, rough electricity usage, and what you want — lower bills, backup power, or EV charging.",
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
    title: "Your energy project at a glance.",
    text: "See your site's status, key numbers, and the most important next step — all in one place, without digging through spreadsheets.",
  },
  {
    label: "Plan",
    title: "Tell us about your site and goals.",
    text: "Answer plain questions about your location, electricity use, and what matters most. SafariCharge builds the technical picture behind the scenes.",
  },
  {
    label: "Simulate",
    title: "See how it would actually work.",
    text: "Watch how your system handles a real day — morning peaks, cloudy afternoons, evening demand — so you know what to expect before committing.",
  },
  {
    label: "Projects",
    title: "Compare options side by side.",
    text: "Look at two or three scenarios together and understand the real difference in cost, savings, and reliability before making a decision.",
  },
  {
    label: "Assistant",
    title: "Ask questions in plain language.",
    text: "Not sure what a result means? Ask. The assistant answers based on your actual project numbers, not generic information.",
  },
] as const;

export const useCases = [
  {
    title: "Business owners",
    text: "Understand what solar and storage could realistically save — with clear numbers — before committing to any quote.",
  },
  {
    title: "Hotels and hospitality",
    text: "Keep guests comfortable during grid outages while cutting fuel and electricity costs with a system sized for your actual demand.",
  },
  {
    title: "Property and facilities managers",
    text: "Model the impact of solar, backup power, or EV charging on your operating costs before signing off on capital spend.",
  },
  {
    title: "Fleet and transport operators",
    text: "Plan EV charging around your existing power supply so you avoid expensive demand spikes or grid upgrades.",
  },
] as const;

export const trustPoints = [
  "All numbers come with their assumptions shown — no hidden figures",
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
    question: "How is this different from getting a quote from an installer?",
    answer:
      "SafariCharge helps you understand your options before you approach contractors. You'll know what to ask for, what the numbers should roughly look like, and whether a quote is in the right range.",
  },
  {
    question: "Is this a final engineering design?",
    answer:
      "No. SafariCharge gives you a clear, well-reasoned starting point for your energy project. A qualified installer still needs to carry out a site survey and produce the final system design.",
  },
] as const;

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
