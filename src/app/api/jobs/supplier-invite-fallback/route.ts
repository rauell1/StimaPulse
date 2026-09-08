import { NextRequest, NextResponse } from "next/server";
import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { db } from "@/db";
import { supplierInvitations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";
import { z } from "zod";
import { sendEmail } from "@/lib/email/client";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

async function handler(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = z.object({ inviteId: z.string().uuid() }).strict().safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid inviteId" }, { status: 400 });

  const invite = await db().query.supplierInvitations.findFirst({
    where: eq(supplierInvitations.id, parsed.data.inviteId)
  });

  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  if (!invite.viewedAt && invite.status === "pending") {
    await sendEmail({
      to: invite.supplierEmail,
      subject: "Reminder: SafariCharge quotation invitation",
      html: "<p>You have an unopened SafariCharge request for quotation.</p><p>Use the secure invitation link from the original email, or contact the buyer for a replacement.</p>",
      text: "You have an unopened SafariCharge request for quotation. Use the secure invitation link from the original email, or contact the buyer for a replacement.",
    });
    logger.info("supplier invitation reminder processed", { invitationId: invite.id });
  } else {
    logger.info("supplier invitation reminder skipped", { invitationId: invite.id, status: invite.status });
  }

  return NextResponse.json({ success: true });
}

export const POST =
  process.env.NODE_ENV === "production" &&
  serverEnv().BACKGROUND_JOBS_MODE === "qstash"
    ? verifySignatureAppRouter(handler)
    : handler;
