import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { db } from "@/db";
import { supplierInvitations, procurementRfqs } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";
import { Client as QStashClient } from "@upstash/qstash";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const context = await getWorkspaceContext();
  if (!context?.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { rfqId, supplierEmail } = await request.json();
  if (!rfqId || !supplierEmail) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Verify RFQ belongs to org
  const rfq = await db().query.procurementRfqs.findFirst({
    where: and(
      eq(procurementRfqs.id, rfqId),
      eq(procurementRfqs.organizationId, context.organization.id)
    )
  });

  if (!rfq) {
    return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 14); // Invite valid for 14 days

  const [invite] = await db().insert(supplierInvitations).values({
    organizationId: context.organization.id,
    rfqId,
    supplierEmail: supplierEmail.toLowerCase(),
    token,
    expiresAt,
    invitedBy: context.authUserId,
  }).returning();

  const env = serverEnv();
  
  // Schedule fallback email for 24 hours from now
  if (env.BACKGROUND_JOBS_MODE === "qstash" && env.QSTASH_TOKEN) {
    const qstash = new QStashClient({ token: env.QSTASH_TOKEN });
    const baseUrl = env.APP_BASE_URL || "https://safaricharge.com";
    
    await qstash.publishJSON({
      url: `${baseUrl}/api/jobs/supplier-invite-fallback`,
      body: { inviteId: invite.id },
      delay: "24h",
    });
  } else if (env.BACKGROUND_JOBS_MODE === "inline") {
    // In development, we simulate the fallback email by logging immediately
    console.log(`[INLINE JOB] Scheduled fallback email for supplier invite ${invite.id} (simulated 24h delay)`);
  }

  return NextResponse.json({ invite });
}
