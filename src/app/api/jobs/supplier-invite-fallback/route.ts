import { NextRequest, NextResponse } from "next/server";
import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { db } from "@/db";
import { supplierInvitations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";

export const dynamic = "force-dynamic";

async function handler(request: NextRequest) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.inviteId) {
    return NextResponse.json({ error: "Missing inviteId" }, { status: 400 });
  }

  const invite = await db().query.supplierInvitations.findFirst({
    where: eq(supplierInvitations.id, body.inviteId)
  });

  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  if (!invite.viewedAt && invite.status === "pending") {
    console.log(`[QSTASH JOB] Supplier ${invite.supplierEmail} has not viewed the RFQ. Sending fallback invitation email...`);
  } else {
    console.log(`[QSTASH JOB] Supplier ${invite.supplierEmail} already viewed the RFQ. Skipping fallback email.`);
  }

  return NextResponse.json({ success: true });
}

export const POST =
  process.env.NODE_ENV === "production" &&
  serverEnv().BACKGROUND_JOBS_MODE === "qstash"
    ? verifySignatureAppRouter(handler)
    : handler;
