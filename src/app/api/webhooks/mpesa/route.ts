import { NextResponse } from "next/server";
import { db } from "@/db";
import { mpesaTransactions, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const payload = await req.json();

    // In a real implementation:
    // 1. Verify Daraja payload structure
    // 2. Extract CheckoutRequestID and ResultCode
    
    // Mocking extraction from payload
    const body = payload.Body?.stkCallback;
    if (!body) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const checkoutRequestId = body.CheckoutRequestID;
    const resultCode = body.ResultCode;

    if (resultCode === 0) {
      // Success!
      const receipt = body.CallbackMetadata?.Item?.find((i: any) => i.Name === "MpesaReceiptNumber")?.Value;

      await db().transaction(async (tx) => {
        // 1. Update transaction
        const [txRecord] = await tx.update(mpesaTransactions)
          .set({ status: "completed", receiptNumber: receipt })
          .where(eq(mpesaTransactions.checkoutRequestId, checkoutRequestId))
          .returning({ organizationId: mpesaTransactions.organizationId });

        if (txRecord) {
          // 2. Upgrade organization to premium for 30 days
          const expiresAt = new Date();
          expiresAt.setDate(expiresAt.getDate() + 30);
          
          await tx.update(organizations)
            .set({ planTier: "premium", planExpiresAt: expiresAt })
            .where(eq(organizations.id, txRecord.organizationId));
        }
      });
    } else {
      // Failed payment
      await db().update(mpesaTransactions)
        .set({ status: "failed" })
        .where(eq(mpesaTransactions.checkoutRequestId, checkoutRequestId));
    }

    return NextResponse.json({ status: "success" }, { status: 200 });
  } catch (error) {
    console.error("MPESA Webhook Error:", error);
    return NextResponse.json({ error: "Webhook failed" }, { status: 500 });
  }
}
