import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";
export const metadata: Metadata = pageMetadata({ title: "Company", description: "Why SafariCharge exists and how it approaches infrastructure decisions across African markets.", path: "/company" });
export default function CompanyPage(){return <InformationPage eyebrow="Company" title="Better infrastructure starts with a clearer decision." intro="SafariCharge is building an evidence-led workspace for the people who plan, finance, approve, procure, and operate distributed energy and electric-mobility infrastructure across Africa." sections={[
  {kicker:"Purpose",title:"Make complexity understandable",text:"Technical models should support decisions without forcing every stakeholder to become an energy engineer."},
  {kicker:"Approach",title:"Local context, explicit evidence",text:"Markets, currencies, tariffs, climate, utility constraints, and procurement realities vary. SafariCharge treats local data and provenance as part of the product."},
  {kicker:"Principle",title:"No black-box confidence",text:"A polished answer is not enough. Users should be able to inspect assumptions, warnings, versions, and professional-review requirements."},
  {kicker:"Direction",title:"Connect the full asset lifecycle",text:"The platform is moving from planning and reports through procurement and operational reconciliation, with external services activated only after their evidence and ownership gates are satisfied."}
]} disclosure={{title:"Company information still to publish",text:"Before commercial launch, the owner should add the registered legal entity, physical business address, leadership biographies, professional registrations, general commercial email, telephone number, and verified reference projects. SafariCharge will not fabricate those trust signals."}}/>}
