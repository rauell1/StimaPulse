import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { supplierQuotes, supplierInvitations, procurementRfqs } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const rfqId = formData.get("rfqId")?.toString();
    const token = formData.get("token")?.toString();
    const currency = formData.get("currency")?.toString();
    const validUntil = formData.get("validUntil")?.toString();
    const leadTimeDays = parseInt(formData.get("leadTimeDays")?.toString() || "0", 10);
    const warrantyYears = parseFloat(formData.get("warrantyYears")?.toString() || "0");
    const quoteDataStr = formData.get("quoteData")?.toString();

    if (!rfqId || !token || !currency || !validUntil || !quoteDataStr) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
    }

    // Validate Token and RFQ
    const invite = await db().query.supplierInvitations.findFirst({
      where: and(
        eq(supplierInvitations.rfqId, rfqId),
        eq(supplierInvitations.token, token)
      )
    });

    if (!invite || invite.status === "revoked" || new Date() > invite.expiresAt) {
      return NextResponse.json({ error: "Invalid or expired invitation" }, { status: 403 });
    }

    const quoteData = JSON.parse(quoteDataStr);

    // Insert Quote
    await db().insert(supplierQuotes).values({
      organizationId: invite.organizationId,
      rfqId,
      supplierId: session.user.id,
      currency,
      validUntil,
      leadTimeDays,
      warrantyYears,
      quote: quoteData,
      normalized: quoteData, // Normally you'd have logic to normalize here
    });

    // Update invite status
    await db().update(supplierInvitations)
      .set({ status: "submitted" })
      .where(eq(supplierInvitations.id, invite.id));

    // Redirect back to the exchange page to see the success message
    return NextResponse.redirect(new URL(`/exchange/rfq/${rfqId}?token=${token}`, req.url), 303);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Invalid payload or internal error" }, { status: 400 });
  }
}
