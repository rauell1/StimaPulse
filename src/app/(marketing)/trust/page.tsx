import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";
export const metadata: Metadata = pageMetadata({ title: "Trust centre", description: "StimaPulse security, privacy, calculation transparency, data boundaries, and operational readiness.", path: "/trust" });
export default function TrustPage(){return <InformationPage path="/trust" seoTitle="Trust centre | StimaPulse" description="StimaPulse security, privacy, calculation transparency, data boundaries, and operational readiness." eyebrow="Trust centre" title="Trust is a record, not a slogan." intro="StimaPulse is designed so you can see what produced a result, who can see it, what changed, and which claims still need checking by someone independent." sections={[
  {kicker:"Security",title:"Protected by default",text:"Your account and data are protected by secure sign-in, access limited to your organization, and logs that hide personal details."},
  {kicker:"Privacy",title:"Collect only what the work needs",text:"Consent settings, privacy notices, account deletion and keeping each organization's information separate protect personal and project information."},
  {kicker:"Evidence",title:"Keep assumptions attached",text:"Inputs, calculation versions, warnings, approvals and a history of changes stay connected to the decision they support."},
  {kicker:"Availability",title:"Say so when something is missing",text:"When a tariff, forecast, optimization service, monitoring provider or storage connection is not approved or set up, the product tells you instead of inventing a result."},
  {kicker:"Operations",title:"Keep the service reliable",text:"We monitor the service and check every update before it goes live."},
  {kicker:"Disclosure",title:"Track known gaps",text:"Known gaps in validation, providers, data and operations are written down, so customers and reviewers can tell what is built from what is switched on."}
]} disclosure={{title:"No certification claim is implied",text:"Security and engineering controls described here reflect implemented application behavior and documented operating requirements. They do not represent ISO certification, a professional engineering sign-off, or a guarantee of a particular project outcome."}}/>}
