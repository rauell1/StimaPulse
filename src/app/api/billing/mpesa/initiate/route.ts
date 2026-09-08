import { billingDisabledResponse } from "@/lib/billing/disabled";

/** Billing remains disabled until plans, tax treatment, credentials, and reconciliation are approved. */
export async function POST() {
  return billingDisabledResponse();
}
