import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";
export const metadata: Metadata = pageMetadata({ title: "Deliverables", description: "See the assessments, reports, proposals, procurement records, and operational evidence SafariCharge helps teams prepare.", path: "/deliverables" });
export default function DeliverablesPage(){return <InformationPage eyebrow="Deliverables" title="Outputs people can review, challenge, and act on." intro="A recommendation is only useful when its basis is visible. SafariCharge keeps decisions connected to their inputs, versions, warnings, and next actions." sections={[
  {kicker:"01",title:"Site and fleet assessment",text:"A structured baseline covering location, demand, operating patterns, existing assets, tariffs, constraints, and missing information."},
  {kicker:"02",title:"Scenario comparison",text:"Side-by-side technical and financial outcomes for credible solar, storage, grid, backup, and EV charging configurations."},
  {kicker:"03",title:"Decision-ready report",text:"A clear recommendation with assumptions, calculated outcomes, warnings, equipment basis, uncertainty, and actions requiring professional verification."},
  {kicker:"04",title:"Proposal and investment case",text:"A client-facing explanation of the recommended direction, cost and benefit evidence, implementation logic, and decision gates."},
  {kicker:"05",title:"Procurement record",text:"Structured RFQ requirements, supplier records, quotation comparisons, audit history, and controlled decision evidence."},
  {kicker:"06",title:"Performance evidence",text:"A framework for reconciling the approved plan with measured energy, charger, and operational data when integrations are activated."}
]} disclosure={{title:"Honest output authority",text:"Browser previews are planning aids. Authoritative reports are produced from persisted, versioned runs. External forecasts, telemetry, tariffs, and scientific validation are shown as unavailable unless their approved data and services are actually configured."}}/>}
