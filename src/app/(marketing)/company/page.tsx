import type { Metadata } from "next";
import { APPROVED_INDIVIDUAL_OPERATOR } from "@/features/legal/approved-operator";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description: "StimaPulse helps businesses in Kenya think clearly about solar, backup power and EV charging, and get the right system without the guesswork.",
  path: "/company",
});

export default function CompanyPage() {
  const operator = APPROVED_INDIVIDUAL_OPERATOR;
  return <InformationPage
    path="/company"
    seoTitle="About StimaPulse"
    description="StimaPulse helps businesses in Kenya think clearly about solar, backup power and EV charging, and get the right system without the guesswork."
    eyebrow="About"
    title="Clear thinking about energy, for every business."
    intro="StimaPulse exists to make energy decisions simple. A business should be able to see what a system costs, what it saves and what it rests on, before money changes hands, and then get that system without the guesswork."
    sections={[
      {
        kicker: "Why we exist", title: "Buying energy should not be confusing",
        text: "Most businesses meet solar through a sales visit and a quote that is hard to compare with the next one. StimaPulse gives you your own numbers first, so every conversation with a supplier starts from what your business actually needs.",
      },
      {
        kicker: "How we work", title: "Plain answers, real Kenyan numbers",
        text: "We lead with cost, savings and payback in shillings, and keep the engineering detail one click away. Our figures use reviewed KPLC tariffs, current EPRA fuel prices and solar data for every county, and we update them as they change.",
      },
      {
        kicker: "What we promise", title: "Nothing hidden, nothing overstated",
        text: "Every result shows its assumptions. When something needs a site survey or a licensed engineer, we say so plainly, and we do not show features or data that are not switched on.",
        href: "/methodology", linkLabel: "How we calculate",
      },
      {
        kicker: "Who we are", title: `Built in ${operator.address.split(", ").pop()}, Kenya`,
        text: `StimaPulse is founded and run by ${operator.name}, based at ${operator.address}, Kenya. For questions about your plan or a project, use the contact form. For privacy questions, write to ${operator.email}.`,
        href: "/contact", linkLabel: "Talk to us",
      },
    ]}
  />;
}
