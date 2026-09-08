import { billingDisabledResponse } from "@/lib/billing/disabled";

/** Never accept unauthenticated provider state changes. */
export async function POST() {
  return billingDisabledResponse();
}
