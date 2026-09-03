import { NextResponse } from "next/server";

/**
 * Stripe billing is not operational until commercial terms, credentials, and
 * signature verification are approved. Fail closed so an unsigned request can
 * never change an organization's plan.
 */
export async function POST() {
  return NextResponse.json(
    { error: "Stripe billing is not configured." },
    { status: 503 },
  );
}
