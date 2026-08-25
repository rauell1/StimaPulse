import { NextResponse } from "next/server";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

export async function POST(req: Request) {
  try {
    const payload = await req.json();

    const billRefNumber = payload.BillRefNumber; 

    const uuidSchema = z.string().uuid();
    const isValidUuid = uuidSchema.safeParse(billRefNumber).success;

    if (!billRefNumber || !isValidUuid) {
      return NextResponse.json({
        ResultCode: "C2B00011",
        ResultDesc: "Invalid Account Number format. Please enter your Organization ID."
      }, { status: 200 }); // Must return 200 to Safaricom with rejection code
    }

    const org = await db().query.organizations.findFirst({
      where: eq(organizations.id, billRefNumber)
    });

    if (!org) {
      return NextResponse.json({
        ResultCode: "C2B00012",
        ResultDesc: "Organization not found."
      }, { status: 200 });
    }

    // Accept payment
    return NextResponse.json({
      ResultCode: "0",
      ResultDesc: "Accepted"
    }, { status: 200 });
  } catch (error) {
    console.error("C2B Validation Error:", error);
    return NextResponse.json({ ResultCode: "C2B00013", ResultDesc: "Server Error" }, { status: 200 });
  }
}
