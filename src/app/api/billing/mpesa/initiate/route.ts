import { NextResponse } from "next/server";
import { initiateStkPush } from "@/lib/billing/mpesa";
import { db } from "@/db";
import { mpesaTransactions } from "@/db/schema";

export async function POST(req: Request) {
  try {
    const { phoneNumber, amount, organizationId } = await req.json();

    if (!phoneNumber || !amount || !organizationId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const checkoutRequestId = "req_" + Date.now();
    const result = await initiateStkPush(phoneNumber, amount, checkoutRequestId);

    await db().insert(mpesaTransactions).values({
      organizationId,
      checkoutRequestId: result.CheckoutRequestID,
      amount: amount.toString(),
      phoneNumber,
      status: "pending"
    });

    return NextResponse.json({ status: "success", checkoutRequestId: result.CheckoutRequestID }, { status: 200 });
  } catch (error) {
    console.error("MPESA Initiate Error:", error);
    return NextResponse.json({ error: "Failed to initiate M-PESA payment" }, { status: 500 });
  }
}
