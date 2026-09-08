import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { procurementRfqs, supplierInvitations, supplierQuotes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { hashInvitationToken, normalizeSupplierEmail } from "@/features/suppliers/security";

export const dynamic = "force-dynamic";

export default async function SupplierExchangePage({
  params,
  searchParams,
}: {
  params: Promise<{ rfqId: string }>;
  searchParams: Promise<{ token?: string; submitted?: string }>;
}) {
  const { rfqId } = await params;
  const { token, submitted } = await searchParams;

  if (submitted === "true") {
    return (
      <div className="card" role="status">
        <h2>Quotation submitted</h2>
        <p>Your sealed bid was recorded successfully. You may close this page.</p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="card">
        <h2>Invalid Invitation</h2>
        <p>You must use the secure link provided in your email to access this RFQ.</p>
      </div>
    );
  }

  // 1. Verify Token
  const invite = await db().query.supplierInvitations.findFirst({
    where: and(
      eq(supplierInvitations.rfqId, rfqId),
      eq(supplierInvitations.token, hashInvitationToken(token))
    )
  });

  if (!invite || invite.status === "revoked" || new Date() > invite.expiresAt) {
    return (
      <div className="card">
        <h2>Invitation Expired or Invalid</h2>
        <p>This secure link is no longer valid. Please contact the client for a new invitation.</p>
      </div>
    );
  }

  // 2. Enforce authentication and bind the account to the invited address.
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    // Supplier must log in or create an account to submit the quote securely
    redirect(`/auth/sign-in?callbackUrl=/exchange/rfq/${rfqId}?token=${token}`);
  }

  if (
    session.user.emailVerified !== true ||
    !session.user.email ||
    normalizeSupplierEmail(session.user.email) !== invite.supplierEmail
  ) {
    return (
      <div className="card">
        <h2>Invitation identity mismatch</h2>
        <p>Sign in with the verified email address that received this invitation.</p>
      </div>
    );
  }

  // Only the intended, verified supplier can mark an invitation as viewed.
  if (invite.status === "pending") {
    await db().update(supplierInvitations)
      .set({ status: "viewed", viewedAt: new Date() })
      .where(and(
        eq(supplierInvitations.id, invite.id),
        eq(supplierInvitations.status, "pending"),
      ));
  }

  // 3. Load the RFQ
  const rfq = await db().query.procurementRfqs.findFirst({
    where: eq(procurementRfqs.id, rfqId)
  });

  if (!rfq) notFound();

  // 4. Check if they already submitted a quote
  const existingQuote = await db().query.supplierQuotes.findFirst({
    where: and(
      eq(supplierQuotes.rfqId, rfqId),
      eq(supplierQuotes.supplierId, session.user.id)
    )
  });

  return (
    <div>
      <header style={{ marginBottom: "32px" }}>
        <p className="eyebrow"><span /> Request for Quotation</p>
        <h1>{rfq.title}</h1>
        <p className="ws-muted">Status: {rfq.status.toUpperCase()} | Closes: {rfq.closesAt?.toLocaleDateString() ?? "TBD"}</p>
      </header>

      <section className="card" style={{ marginBottom: "32px" }}>
        <h2>Project Specifications</h2>
        <p className="ws-muted" style={{ marginBottom: "16px" }}>
          The client has requested bids based on the following configurations.
        </p>
        <div style={{ background: "var(--bg-subtle)", padding: "16px", borderRadius: "8px" }}>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: "0.875rem" }}>
            {JSON.stringify(rfq.lines, null, 2)}
          </pre>
        </div>
      </section>

      <section className="card">
        <h2>Submit Your Quotation</h2>
        {existingQuote ? (
          <div>
            <p style={{ color: "var(--success-color)", fontWeight: 500, marginBottom: "16px" }}>
              ✓ You have already submitted a quote for this RFQ.
            </p>
            <p className="ws-muted">Your bid is securely sealed until the client closes the RFQ.</p>
          </div>
        ) : (
          <form action="/api/suppliers/quotes" method="POST" className="ws-form">
            <input type="hidden" name="rfqId" value={rfqId} />
            <input type="hidden" name="token" value={token} />
            
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <label>
                Currency
                <select name="currency" required defaultValue={rfq.evaluationCurrency}>
                  <option value="USD">USD</option>
                  <option value="KES">KES</option>
                  <option value="ZAR">ZAR</option>
                  <option value="EUR">EUR</option>
                </select>
              </label>
              
              <label>
                Quote Validity (Date)
                <input type="date" name="validUntil" required />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <label>
                Lead Time (Days)
                <input type="number" name="leadTimeDays" min="1" required placeholder="e.g. 45" />
              </label>
              
              <label>
                System Warranty (Years)
                <input type="number" name="warrantyYears" min="1" step="0.5" required placeholder="e.g. 10" />
              </label>
            </div>

            <label>
              Detailed Pricing & Equipment Spec (JSON)
              <textarea name="quoteData" rows={6} required placeholder='{"solarCapacityKw": 100, "totalPrice": 120000}'></textarea>
            </label>
            
            <p className="ws-muted" style={{ fontSize: "0.875rem", marginTop: "16px" }}>
              By submitting this form, your quotation is cryptographically sealed and recorded under your verified identity ({session.user.email}). Competing suppliers cannot see this bid.
            </p>
            
            <button type="submit" className="primary-button" style={{ marginTop: "24px" }}>
              Submit Sealed Bid
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
