import { PLANS } from "@/lib/billing/plans";

/**
 * The only customer-facing offer: every workspace capability is free.
 * Calculation limits are technical fair-use safeguards, not paid tiers.
 */
export const PLAN_OFFERS = [
  {
    id: "free",
    name: "All features",
    price: "KES 0",
    priceNote: "No subscription or payment required",
    summary: "Sign up, create a workspace and build with the complete StimaPulse toolkit.",
    features: [
      "All project, assessment and simulation tools",
      "Word and PDF proposals, exports and shareable reports",
      "Custom tariffs, optimization, finance, fleet and monitoring tools",
      "Proposal videos and team workspaces",
      `Technical fair-use safeguards: ${PLANS.free.calculationsPerMonth.toLocaleString("en-KE")} calculations per month`,
    ],
  },
] as const;

/** Business types the public pages speak to, each pointing at the guidance most useful to it. */
export const BUSINESS_TYPES = [
  { label: "Shops and offices", href: "/solutions#shops-and-offices" },
  { label: "Hotels and lodges", href: "/solutions#hotels-and-lodges" },
  { label: "Factories and workshops", href: "/solutions#factories-and-workshops" },
  { label: "Farms and agribusiness", href: "/solutions#farms-and-agribusiness" },
  { label: "Schools and clinics", href: "/solutions#schools-and-clinics" },
  { label: "Fleets and EV charging", href: "/solutions#fleets-and-ev-charging" },
] as const;
