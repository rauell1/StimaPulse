import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { pageMetadata } from "@/features/marketing/metadata";

const title = "Commercial and industrial solar in Kenya";
const description = "Plan commercial and industrial (C&I) solar for factories, offices, hotels, hospitals and campuses in Kenya: demand charges, time-of-use tariffs, payback and supplier comparison.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/commercial-solar",
  keywords: ["commercial solar Kenya", "industrial solar Kenya", "C&I solar", "solar for factories", "solar for hotels", "solar for hospitals", "reduce demand charges", "solar payback Kenya", "solar for schools Kenya"],
});

const faqs: Faq[] = [
  { question: "How much can a business save with solar in Kenya?", answer: "Savings depend on how much of your consumption happens during daylight, your KPLC tariff class, time-of-use windows, demand charges and levies. StimaPulse calculates savings against reviewed tariff data for your class so the estimate reflects your bill structure, not a generic per-kWh figure." },
  { question: "Can solar reduce KPLC demand charges?", answer: "Solar alone often reduces energy charges more than demand charges, because peak demand can occur when the sun is weak. Batteries or load scheduling can reduce peaks. StimaPulse shows the effect on both energy and demand charges separately." },
  { question: "What is the payback period for commercial solar?", answer: "Payback is the installed cost divided by annual net savings, adjusted for maintenance, battery replacement and tariff changes. StimaPulse shows payback with every assumption visible so finance teams can test them." },
  { question: "How do I compare solar supplier quotes fairly?", answer: "Compare like-for-like: system size, exact equipment models, expected yield, warranties, exclusions and support. StimaPulse records structured requirements and quotation responses so differences are visible." },
  { question: "Does StimaPulse install solar systems?", answer: "No. StimaPulse is planning and decision software. Installation, final design and commissioning are carried out by licensed installers and engineers, whom you can compare using StimaPulse procurement records." },
];

export default function CommercialSolarPage() {
  return <GuidePage path="/commercial-solar" eyebrow="Commercial solar" seoTitle={title} description={description}
    title="A solar business case your finance team can check."
    intro="Factories, offices, hotels, hospitals, schools and campuses pay for electricity through energy rates, demand charges, time-of-use windows and levies. StimaPulse models all of them so the solar case is built on your real bill structure."
    faqs={faqs}
    sections={[
      { kicker: "Baseline", title: "Understand the current bill", text: "Energy, demand, time-of-use and levy components are separated so you can see which part solar, storage or load shifting can actually reduce.", href: "/kenya-electricity-tariffs", linkLabel: "Reviewed KPLC commercial tariffs" },
      { kicker: "Options", title: "Compare credible configurations", text: "Test rooftop or ground PV, battery storage, generator integration and load scheduling side by side with the same load and tariff assumptions." },
      { kicker: "Equipment", title: "Use exact models", text: "Select real inverter, panel and battery models, or add your supplier's datasheet. Compatibility checks stop configurations that cannot work.", href: "/solar-sizing", linkLabel: "How sizing works" },
      { kicker: "Finance", title: "Payback with visible assumptions", text: "Installed cost, savings, maintenance, battery replacement and financing are shown together so the board can challenge any number." },
      { kicker: "Procurement", title: "Request and compare quotations", text: "Turn the approved scenario into supplier requirements, collect quotes and compare them against the same baseline." },
      { kicker: "Sectors", title: "Built for institutions", text: "Schools, campuses, healthcare, hospitality, manufacturing and fleet depots each have different operating hours and resilience needs.", href: "/solutions", linkLabel: "Explore solutions" },
    ]} />;
}
