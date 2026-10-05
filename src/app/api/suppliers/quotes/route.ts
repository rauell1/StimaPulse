import { type NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { procurementRfqs, supplierInvitations } from "@/db/schema";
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

import { quotationWrite, isUniqueViolation } from "@/features/suppliers/persistence";

import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";

export const dynamic = "force-dynamic";

const quoteLimiter = createInMemoryRateLimiter({ limit: 10, windowMs: 60 * 60_000 }, "supplier-quote");

export async function POST(req: NextRequest) {
  const decision = await quoteLimiter.check(rateLimitKey("supplier-quote", getClientIp(req.headers)));
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) return tooManyRequestsResponse(decision);

  let formData: FormData;
  try {
    const body = await readBoundedText(req, 65536);
    formData = await new Request(req.url, { method: "POST", headers: { "content-type": req.headers.get("content-type") ?? "" }, body }).formData();
  } catch (error) {
    return NextResponse.json({ error: "Invalid or oversized form payload" }, { status: error instanceof RequestBodyError ? error.status : 400 });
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
    const result = await db().execute(quotationWrite({
      invitationId: invite.id, tokenHash: hashInvitationToken(parsed.data.token),
      supplierEmail: normalizeSupplierEmail(sessionEmail), supplierId: session.user.id,
      currency: parsed.data.currency, validUntil: parsed.data.validUntil,
      leadTimeDays: parsed.data.leadTimeDays, warrantyYears: parsed.data.warrantyYears,
      quote: parsed.data.quoteData,
    }));
    if (!result.rows.length) return NextResponse.json({ error: "The invitation or RFQ is no longer accepting quotations" }, { status: 409 });
  } catch (error) {
    logger.warn("supplier quote submission rejected", {
      invitationId: invite.id,
      rfqId: invite.rfqId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: isUniqueViolation(error)
      ? "A quotation has already been submitted" : "The quotation could not be saved. Try again later." },
      { status: isUniqueViolation(error) ? 409 : 503 });
  }

  const destination = new URL(`/exchange/rfq/${invite.rfqId}`, req.url);
  destination.searchParams.set("submitted", "true");
  return NextResponse.redirect(destination, 303);
}
