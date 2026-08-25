import { NextResponse } from "next/server";
import { db } from "@/db";
import { mpesaB2cRequests } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const payload = await req.json();

    const conversationId = payload.ConversationID || payload.QueueTimeoutURL?.ConversationID;

    if (conversationId) {
      await db().update(mpesaB2cRequests)
        .set({ 
          status: "failed",
          errorMessage: "Request timed out at Daraja"
        })
        .where(eq(mpesaB2cRequests.conversationId, conversationId));
    }

    return NextResponse.json({ ResultCode: "0", ResultDesc: "Acknowledged" }, { status: 200 });
  } catch (error) {
    console.error("B2C Timeout Error:", error);
    return NextResponse.json({ ResultCode: "0", ResultDesc: "Acknowledged" }, { status: 200 });
  }
}
