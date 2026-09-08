import { billingDisabledResponse } from "@/lib/billing/disabled";

/** Never mutate payment or entitlement state until authenticated callbacks are enabled. */
export async function POST() {
  return billingDisabledResponse();
}
