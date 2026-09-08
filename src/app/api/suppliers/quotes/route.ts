import { type NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { procurementRfqs, supplierInvitations, supplierQuotes } from "@/db/schema";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/observability/logger";
import {
  createInMemoryRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";
import {
  hashInvitationToken,
  normalizeSupplierEmail,
  supplierQuoteSchema,
} from "@/features/suppliers/security";

export const dynamic = "force-dynamic";

const quoteLimiter = createInMemoryRateLimiter({ limit: 10, windowMs: 60 * 60_000 }, "supplier-quote");

export async function POST(req: NextRequest) {
  const decision = await quoteLimiter.check(rateLimitKey("supplier-quote", getClientIp(req.headers)));
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) return tooManyRequestsResponse(decision);

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form payload" }, { status: 400 });
  }
  const parsed = supplierQuoteSchema.safeParse({
    rfqId: formData.get("rfqId"),
    token: formData.get("token"),
    currency: formData.get("currency"),
    validUntil: formData.get("validUntil"),
    leadTimeDays: formData.get("leadTimeDays"),
    warrantyYears: formData.get("warrantyYears"),
    quoteData: formData.get("quoteData"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quotation details" }, { status: 400 });
  }
  if (new Date(`${parsed.data.validUntil}T23:59:59.999Z`) <= new Date()) {
    return NextResponse.json({ error: "Quote validity must be in the future" }, { status: 400 });
  }

  const { data: session } = await auth.getSession();
  const sessionEmail = session?.user?.email;
  if (!session?.user || !sessionEmail || session.user.emailVerified !== true) {
    return NextResponse.json({ error: "A verified supplier account is required" }, { status: 401 });
  }

  const invite = await db().query.supplierInvitations.findFirst({
    where: and(
      eq(supplierInvitations.rfqId, parsed.data.rfqId),
      eq(supplierInvitations.token, hashInvitationToken(parsed.data.token)),
    ),
  });
  if (
    !invite ||
    !["pending", "viewed"].includes(invite.status) ||
    new Date() > invite.expiresAt
  ) {
    return NextResponse.json({ error: "Invalid or expired invitation" }, { status: 403 });
  }
  if (normalizeSupplierEmail(sessionEmail) !== invite.supplierEmail) {
    return NextResponse.json({ error: "This invitation belongs to another supplier" }, { status: 403 });
  }

  const rfq = await db().query.procurementRfqs.findFirst({
    where: and(
      eq(procurementRfqs.id, invite.rfqId),
      eq(procurementRfqs.organizationId, invite.organizationId),
    ),
  });
  if (!rfq || rfq.status !== "issued" || (rfq.closesAt && rfq.closesAt < new Date())) {
    return NextResponse.json({ error: "This RFQ is not accepting quotations" }, { status: 409 });
  }

  try {
    await db().transaction(async (tx) => {
      await tx.insert(supplierQuotes).values({
        organizationId: invite.organizationId,
        rfqId: invite.rfqId,
        supplierId: session.user.id,
        currency: parsed.data.currency,
        validUntil: parsed.data.validUntil,
        leadTimeDays: parsed.data.leadTimeDays,
        warrantyYears: parsed.data.warrantyYears,
        quote: parsed.data.quoteData,
        normalized: parsed.data.quoteData,
      });
      const updated = await tx.update(supplierInvitations)
        .set({ status: "submitted" })
        .where(and(
          eq(supplierInvitations.id, invite.id),
          inArray(supplierInvitations.status, ["pending", "viewed"]),
        ))
        .returning({ id: supplierInvitations.id });
      if (updated.length !== 1) throw new Error("Invitation was already consumed");
    });
  } catch (error) {
    logger.warn("supplier quote submission rejected", {
      invitationId: invite.id,
      rfqId: invite.rfqId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "A quotation has already been submitted" }, { status: 409 });
  }

  const destination = new URL(`/exchange/rfq/${invite.rfqId}`, req.url);
  destination.searchParams.set("submitted", "true");
  return NextResponse.redirect(destination, 303);
}
