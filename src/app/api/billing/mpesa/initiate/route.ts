import { NextResponse } from "next/server";

/** Billing remains disabled until plans, tax treatment, credentials, and reconciliation are approved. */
export async function POST() {
  return NextResponse.json(
    { error: "M-Pesa billing is not configured." },
    { status: 503 },
  );
}
