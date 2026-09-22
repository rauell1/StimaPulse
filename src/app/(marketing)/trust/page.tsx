import type { Metadata } from "next";
import { pageMetadata } from "@/features/marketing/metadata";
import { InformationPage } from "@/features/marketing/components/information-page";
export const metadata: Metadata = pageMetadata({ title: "Trust centre", description: "SafariCharge security, privacy, calculation transparency, data boundaries, and operational readiness.", path: "/trust" });
export default function TrustPage(){return <InformationPage eyebrow="Trust centre" title="Trust is a record, not a slogan." intro="SafariCharge is designed so teams can see what produced a result, who can access it, what changed, and which claims still require external verification." sections={[
  {kicker:"Security",title:"Protected by default",text:"Server-side sessions, organization-scoped authorization, strict cookies, security headers, rate limits, signed jobs, redacted logs, and environment validation protect the application boundary."},
  {kicker:"Privacy",title:"Collect only what the workflow needs",text:"Consent controls, privacy notices, account deletion, and organization isolation support responsible handling of personal and project information."},
  {kicker:"Evidence",title:"Keep assumptions attached",text:"Calculation inputs, versions, warnings, report authority, approvals, and audit events remain connected to the decision they support."},
  {kicker:"Availability",title:"Fail visibly",text:"When a tariff, forecast, optimization service, telemetry provider, or storage integration is not approved or configured, the product reports that state rather than inventing a result."},
  {kicker:"Operations",title:"Verify the deployed system",text:"Health and readiness endpoints, structured observability, migration checks, queues, idempotency, and deployment verification support reliable operation."},
  {kicker:"Disclosure",title:"Track known gaps",text:"Validation, provider, data, and operational gates are documented so customers and reviewers can distinguish implemented software from activated services."}
]} disclosure={{title:"No certification claim is implied",text:"Security and engineering controls described here reflect implemented application behavior and documented operating requirements. They do not represent ISO certification, a professional engineering sign-off, or a guarantee of a particular project outcome."}}/>}
