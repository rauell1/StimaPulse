import { NextResponse } from "next/server";

/**
 * Billing endpoints fail closed until provider authentication, reconciliation,
 * pricing, tax, and entitlement rules have been approved and implemented.
 */
export function billingDisabledResponse(provider: "M-Pesa" | "Stripe" = "M-Pesa") {
  return NextResponse.json(
    { error: `${provider} billing is not configured.` },
    { status: 503 },
  );
}
