import { sql } from "drizzle-orm";

/** HTTP-driver compatible atomic writes; no interactive transactions. */
export function invitationWrite(input: {
  id: string; organizationId: string; rfqId: string; supplierEmail: string;
  tokenHash: string; expiresAt: Date; authUserId: string;
}) {
  return sql`WITH eligible AS (
    SELECT id FROM procurement_rfqs WHERE id = ${input.rfqId}::uuid
      AND organization_id = ${input.organizationId}::uuid AND status = 'issued'
      AND (closes_at IS NULL OR closes_at > now()) FOR UPDATE
  ), invitation AS (
    INSERT INTO supplier_invitations (id, organization_id, rfq_id, supplier_email, token, expires_at, invited_by)
    SELECT ${input.id}::uuid, ${input.organizationId}::uuid, id, ${input.supplierEmail},
      ${input.tokenHash}, ${input.expiresAt.toISOString()}::timestamptz, ${input.authUserId} FROM eligible
    RETURNING id, organization_id
  ), audit AS (
    INSERT INTO audit_events (organization_id, auth_user_id, action, subject_type, subject_id, metadata)
    SELECT organization_id, ${input.authUserId}, 'supplier.invite', 'supplier_invitation', id,
      jsonb_build_object('rfqId', ${input.rfqId}::text) FROM invitation
  ) SELECT id FROM invitation`;
}

export function quotationWrite(input: {
  invitationId: string; tokenHash: string; supplierEmail: string; supplierId: string;
  currency: string; validUntil: string; leadTimeDays: number; warrantyYears: number;
  quote: Record<string, unknown>;
}) {
  return sql`WITH eligible AS (
    SELECT i.id FROM supplier_invitations i JOIN procurement_rfqs r
      ON r.id = i.rfq_id AND r.organization_id = i.organization_id
    WHERE i.id = ${input.invitationId}::uuid AND i.token = ${input.tokenHash}
      AND i.supplier_email = ${input.supplierEmail} AND i.expires_at > now()
      AND i.status IN ('pending', 'viewed') AND r.status = 'issued'
      AND (r.closes_at IS NULL OR r.closes_at > now()) FOR UPDATE OF r
  ), claimed AS (
    UPDATE supplier_invitations SET status = 'submitted'
    WHERE id IN (SELECT id FROM eligible) AND status IN ('pending', 'viewed') AND expires_at > now()
    RETURNING organization_id, rfq_id
  ) INSERT INTO supplier_quotes
    (organization_id, rfq_id, supplier_id, currency, valid_until, lead_time_days, warranty_years, quote, normalized)
    SELECT organization_id, rfq_id, ${input.supplierId}, ${input.currency}, ${input.validUntil}::date,
      ${input.leadTimeDays}, ${input.warrantyYears}, ${JSON.stringify(input.quote)}::jsonb,
      ${JSON.stringify(input.quote)}::jsonb FROM claimed RETURNING id`;
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { code?: string; cause?: unknown };
  return value.code === "23505" || (value.cause !== error && isUniqueViolation(value.cause));
}

/** Null deadlines remain open; creation age never determines the response window. */
export function expiredRfqWrite() {
  return sql`UPDATE procurement_rfqs SET status = 'closed', updated_at = now()
    WHERE status = 'issued' AND closes_at IS NOT NULL AND closes_at < now() RETURNING id`;
}
