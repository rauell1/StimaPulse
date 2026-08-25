import { NextResponse } from "next/server";
import { db } from "@/db";
import { mpesaC2bTransactions, organizations } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const organizationId = payload.BillRefNumber;

    await db().transaction(async (tx) => {
      // 1. Record transaction
      await tx.insert(mpesaC2bTransactions).values({
        organizationId,
        transId: payload.TransID,
        transAmount: payload.TransAmount,
        billRefNumber: organizationId,
        msisdn: payload.MSISDN,
        firstName: payload.FirstName,
        status: "completed"
      });

      // 2. Upgrade tier
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);
      
      await tx.update(organizations)
        .set({ planTier: "premium", planExpiresAt: expiresAt })
        .where(eq(organizations.id, organizationId));
    });

    return NextResponse.json({ ResultCode: "0", ResultDesc: "Success" }, { status: 200 });
  } catch (error) {
    console.error("C2B Confirmation Error:", error);
    // Even if it fails internally, acknowledge Safaricom to stop retries
    return NextResponse.json({ ResultCode: "0", ResultDesc: "Failed internally but acknowledged" }, { status: 200 });
  }
}
