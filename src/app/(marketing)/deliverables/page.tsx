import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";

export const metadata: Metadata = pageMetadata({
  title: "What you get",
  description: "The estimates, plans and board-ready proposals a business gets from StimaPulse, and which are free.",
  path: "/deliverables",
});

export default function DeliverablesPage() {
  return <InformationPage
    path="/deliverables"
    seoTitle="What you get | StimaPulse"
    description="The estimates, plans and board-ready proposals a business gets from StimaPulse, and which are free."
    eyebrow="What you get"
    title="Answers you can act on, and show to others."
    intro="Each step gives you something useful on its own. Stop when you have the answer you need, or carry on to a shareable proposal."
    sections={[
      { kicker: "Free", title: "A first estimate", text: "From your monthly bill: solar size, inverter, battery for backup, monthly savings, a month-by-month chart and payback once you add an installed price.", href: "/tools/solar-calculator", linkLabel: "Try the calculator" },
      { kicker: "Free", title: "A saved plan", text: "Your power needs, location, tariff and chosen equipment kept together in one project, with cost, first-year savings and payback, and warnings where information is missing." },
      { kicker: "Free", title: "Options side by side", text: "Compare different system sizes, batteries or equipment choices for the same site, with the assumptions behind each one visible." },
      { kicker: "Free and Pro", title: "A report to share", text: "A web report on every plan, with charts, equipment checks and calculations. Pro adds professional Word and PDF versions for your board, lender or partners." },
      { kicker: "Pro", title: "Finance and sizing checks", text: "Test financing structures, compare system sizes across tariffs, and prepare equipment monitoring for the whole organization." },
      { kicker: "Where available", title: "Checks against real readings", text: "After installation, upload readings from your inverter or meter to compare actual output with the plan. This needs the solar analysis service, and the product says so when it is unavailable." },
    ]}
    disclosure={{ title: "Estimates are clearly labelled", text: "Quick previews are for planning. Saved results record the inputs and calculation version they came from, so a report can be checked later. Anything that needs a site survey or a licensed engineer is marked as such." }}
  />;
}
