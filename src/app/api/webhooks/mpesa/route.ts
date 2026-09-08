import { billingDisabledResponse } from "@/lib/billing/disabled";

/**
 * M-Pesa billing is not operational until commercial terms, Daraja credentials,
 * callback authentication, and reconciliation are approved. Fail closed so an
 * untrusted callback can never change an organization's plan.
 */
export async function POST() {
  return billingDisabledResponse();
}
