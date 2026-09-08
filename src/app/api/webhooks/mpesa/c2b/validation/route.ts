import { billingDisabledResponse } from "@/lib/billing/disabled";

/** Never validate accounts until the commercial M-Pesa integration is enabled. */
export async function POST() {
  return billingDisabledResponse();
}
