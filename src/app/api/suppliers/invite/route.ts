import { type NextRequest, NextResponse } from "next/server";
import { Client as QStashClient } from "@upstash/qstash";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { procurementRfqs } from "@/db/schema";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { can } from "@/lib/authz/policy";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";
import {
  createInMemoryRateLimiter,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";
import {
  createInvitationToken,
  hashInvitationToken,
  supplierInviteSchema,
} from "@/features/suppliers/security";

import { invitationWrite, isUniqueViolation } from "@/features/suppliers/persistence";

import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";

export const dynamic = "force-dynamic";

const inviteLimiter = createInMemoryRateLimiter({ limit: 30, windowMs: 60 * 60_000 }, "supplier-invite");

export async function POST(request: NextRequest) {
  const context = await getWorkspaceContext();
  if (!context?.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const actor = {
    authUserId: context.authUserId,
    organizationId: context.organization.id,
    role: context.organization.role,
    planTier: context.organization.planTier,
    planExpiresAt: context.organization.planExpiresAt,
  };
  if (!can(actor, "procurement.manage", { organizationId: actor.organizationId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const decision = await inviteLimiter.check(rateLimitKey("supplier-invite", actor.authUserId));
  if (decision.available === false) return rateLimitUnavailableResponse() as NextResponse;
  if (!decision.allowed) return tooManyRequestsResponse(decision) as NextResponse;

  let raw: unknown;
  try {
    const body = await readBoundedText(request, 4096);
    if (body.length > 4_096) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    raw = JSON.parse(body);
  } catch (error) {
    return NextResponse.json({ error: "Invalid or oversized JSON" }, { status: error instanceof RequestBodyError ? error.status : 400 });
  }
  const parsed = supplierInviteSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid RFQ or supplier email" }, { status: 400 });
  }

  const rfq = await db().query.procurementRfqs.findFirst({
    where: and(
      eq(procurementRfqs.id, parsed.data.rfqId),
      eq(procurementRfqs.organizationId, actor.organizationId),
    ),
  });
  if (!rfq) return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
  if (rfq.status !== "issued") {
    return NextResponse.json({ error: "Only issued RFQs can accept invitations" }, { status: 409 });
  }

  const rawToken = createInvitationToken();
  const inviteId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60_000);
  try {
    const result = await db().execute(invitationWrite({
      id: inviteId, organizationId: actor.organizationId, rfqId: parsed.data.rfqId,
      supplierEmail: parsed.data.supplierEmail, tokenHash: hashInvitationToken(rawToken),
      expiresAt, authUserId: actor.authUserId,
    }));
    if (!result.rows.length) return NextResponse.json({ error: "This RFQ is not accepting invitations" }, { status: 409 });
  } catch (error) {
    logger.warn("supplier invitation could not be created", {
      organizationId: actor.organizationId,
      rfqId: parsed.data.rfqId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: isUniqueViolation(error)
      ? "Supplier has already been invited" : "The invitation could not be saved. Try again later." },
      { status: isUniqueViolation(error) ? 409 : 503 });
  }

  const env = serverEnv();
  if (env.BACKGROUND_JOBS_MODE === "qstash" && env.QSTASH_TOKEN && env.APP_BASE_URL) {
    try {
      const qstash = new QStashClient({ token: env.QSTASH_TOKEN });
      await qstash.publishJSON({
        url: `${env.APP_BASE_URL}/api/jobs/supplier-invite-fallback`,
        body: { inviteId },
        delay: "24h",
      });
    } catch (error) {
      // The invitation remains valid even when the optional reminder cannot be queued.
      logger.error("supplier invitation reminder could not be scheduled", {
        invitationId: inviteId,
        reason: error instanceof Error ? error.message : "unknown",
      });
    }
  } else {
    logger.info("supplier invitation fallback deferred in inline mode", { inviteId });
  }

  return NextResponse.json({
    invite: { id: inviteId, rfqId: parsed.data.rfqId, token: rawToken, expiresAt },
  }, { status: 201 });
}
