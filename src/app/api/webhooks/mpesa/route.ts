import { NextResponse } from "next/server";

/**
 * M-Pesa billing is not operational until commercial terms, Daraja credentials,
 * callback authentication, and reconciliation are approved. Fail closed so an
 * untrusted callback can never change an organization's plan.
 */
export async function POST() {
  return NextResponse.json(
    { error: "M-Pesa billing is not configured." },
    { status: 503 },
  );
}
