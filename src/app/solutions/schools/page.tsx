import type { Metadata } from "next";
import { InformationPage } from "@/features/marketing/components/information-page";
import { pageMetadata } from "@/features/marketing/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Energy and EV planning for schools",
  description:
    "A clear school and campus workflow for solar, storage, EV charging, procurement, and implementation decisions.",
  path: "/solutions/schools",
});

export default function SchoolsAndCampusesPage() {
  return (
    <InformationPage
      eyebrow="Schools and campuses"
      title="Turn a school infrastructure brief into a decision people can approve."
      intro="SafariCharge helps school leaders, facilities teams, consultants, and boards move from bills, fleet schedules, or an RFQ to a documented energy and charging plan."
      sections={[
        {
          kicker: "01 · Understand",
          title: "Build the campus baseline",
          text: "Bring together teaching-day demand, boarding or residential loads, backup requirements, utility bills, existing generation, and planned fleet activity.",
          bullets: ["Campus operating schedule", "Electricity and fuel baseline", "School-bus routes and charging windows", "Safety, access, and resilience constraints"],
        },
        {
          kicker: "02 · Compare",
          title: "Test credible options",
          text: "Compare solar, storage, grid, backup, and EV-charging configurations while keeping assumptions and limitations visible.",
          bullets: ["Demand and charging coincidence", "Renewable contribution and grid reliance", "Indicative equipment and installation costs", "Warnings requiring professional confirmation"],
        },
        {
          kicker: "03 · Approve",
          title: "Prepare the investment case",
          text: "Translate the preferred option into plain-language outcomes for leadership, finance committees, boards, and funding partners.",
          bullets: ["Budget and simple payback context", "Operational benefits and trade-offs", "Assumption and evidence register", "Clear next-step recommendation"],
        },
        {
          kicker: "04 · Procure",
          title: "Move into delivery with control",
          text: "Keep supplier requirements, evaluation records, approvals, commissioning evidence, and operational follow-up connected to the original decision.",
          bullets: ["Supplier-ready scope and schedules", "Comparable quotation structure", "Handover and commissioning requirements", "Performance and variance evidence"],
        },
      ]}
      disclosure={{
        title: "Start with the information you already have",
        text: "An electricity bill, campus schedule, school-bus plan, supplier quotation, or RFQ can be enough to begin. Detailed design, protection studies, installation, and commissioning remain the responsibility of appropriately licensed professionals.",
      }}
    />
  );
}
