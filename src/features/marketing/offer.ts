import { PLANS } from "@/lib/billing/plans";

/**
 * What a business gets on each plan, in public wording. Allowance numbers come
 * from the billing plans the product enforces, so the public pages cannot drift
 * from the real limits. Pro is priced and paid directly with StimaPulse; the
 * product does not take card or M-Pesa payments itself.
 */
export const PLAN_OFFERS = [
  {
    id: "free",
    name: PLANS.free.name,
    price: "KES 0",
    priceNote: "No card needed",
    summary: "For a business working out whether solar and backup make sense.",
    features: [
      "The public solar calculator, with no account",
      "Unlimited planning previews in the workspace",
      `${PLANS.free.calculationsPerMonth} full saved calculations a month`,
      "Saved projects, web reports and data exports",
    ],
  },
  {
    id: "pro",
    name: PLANS.pro.name,
    price: "Priced for your organization",
    priceNote: "Arranged and paid directly with us",
    summary: "For businesses and advisers preparing to buy, or planning several sites.",
    features: [
      "Everything in Free",
      `Up to ${PLANS.pro.calculationsPerMonth.toLocaleString("en-KE")} full calculations a month`,
      "Professional Word and PDF reports to share with your team, board or bank",
      "Supplier quote requests and side-by-side quote comparison",
      "Custom tariffs, finance tools and monitoring setup",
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
