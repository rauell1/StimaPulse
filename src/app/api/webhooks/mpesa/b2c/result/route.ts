import { NextResponse } from "next/server";
import { db } from "@/db";
import { mpesaB2cRequests } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const result = payload.Result;

    if (!result) {
      return NextResponse.json({ ResultCode: "1", ResultDesc: "Invalid payload" }, { status: 400 });
    }

    const conversationId = result.ConversationID;
    const resultCode = result.ResultCode;

    await db().update(mpesaB2cRequests)
      .set({ 
        status: resultCode === 0 ? "completed" : "failed",
        errorCode: resultCode.toString(),
        errorMessage: result.ResultDesc
      })
      .where(eq(mpesaB2cRequests.conversationId, conversationId));

    return NextResponse.json({ ResultCode: "0", ResultDesc: "Acknowledged" }, { status: 200 });
  } catch (error) {
    console.error("B2C Result Error:", error);
    return NextResponse.json({ ResultCode: "0", ResultDesc: "Failed internally but acknowledged" }, { status: 200 });
  }
}
