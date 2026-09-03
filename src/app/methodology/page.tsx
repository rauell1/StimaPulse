import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";
export const metadata: Metadata = pageMetadata({ title: "Methodology", description: "How SafariCharge handles assumptions, versioned calculations, scenarios, uncertainty, validation, and professional review.", path: "/methodology" });
export default function MethodologyPage(){return <InformationPage eyebrow="Methodology" title="Clear enough to explain. Structured enough to audit." intro="SafariCharge separates user inputs, governed reference data, deterministic calculations, external evidence, and professional judgment so a result never appears more certain than its basis." sections={[
  {kicker:"Inputs",title:"Start with traceable information",text:"Site demand, fleet schedules, tariffs, solar resource, existing assets, equipment assumptions, and constraints are recorded rather than buried in a spreadsheet."},
  {kicker:"Models",title:"Version every calculation",text:"Persisted runs record their engine version, inputs, outputs, warnings, and provenance so later reports can be reproduced and reviewed."},
  {kicker:"Scenarios",title:"Compare decisions, not isolated numbers",text:"Teams can test changes in load, storage, charging, tariffs, costs, weather, and operating strategy while preserving the baseline."},
  {kicker:"Limits",title:"Show uncertainty and missing evidence",text:"Unavailable data and services produce explicit warnings. The platform does not silently replace missing operational evidence with fictional live data."},
  {kicker:"Validation",title:"Keep verification gates visible",text:"Automated tests protect calculation contracts. Independent model comparison and measured-site calibration remain required before stronger validation claims are made."},
  {kicker:"Review",title:"Preserve the professional boundary",text:"A qualified engineer must verify the site, network capacity, electrical protection, final equipment, drawings, and installation design."}
]} disclosure={{title:"Current validation boundary",text:"The platform includes deterministic calculation tests and reproducible dispatch evidence. Independent pvlib or SAM comparison, deployed scientific services, approved production tariffs, and measured-site calibration remain explicit activation gates."}}/>}
