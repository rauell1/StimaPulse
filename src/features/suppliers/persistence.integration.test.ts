import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import { invitationWrite, quotationWrite, expiredRfqWrite } from "./persistence";

const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
describe.skipIf(!local)("real PostgreSQL procurement and RLS", () => {
  const db = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 12 });
  const dialect = new PgDialect();
  const org = crypto.randomUUID(), foreign = crypto.randomUUID(), site = crypto.randomUUID(), scenario = crypto.randomUUID(), rfq = crypto.randomUUID();
  const invite = crypto.randomUUID();
  const tokenHash = "a".repeat(64);
  async function execute(query: ReturnType<typeof invitationWrite>) {
    const built = dialect.sqlToQuery(query); return db.unsafe(built.sql, built.params as Parameters<typeof db.unsafe>[1]);
  }
  beforeAll(async () => {
    await db`INSERT INTO organizations (id, name) VALUES (${org}, 'Security fixture'), (${foreign}, 'Other tenant')`;
    await db`INSERT INTO organization_members (organization_id, auth_user_id, role) VALUES (${org}, 'owner', 'owner'), (${org}, 'viewer', 'viewer')`;
    await db`INSERT INTO sites (id, organization_id, name, country_code, timezone) VALUES (${site}, ${org}, 'Fixture', 'KE', 'Africa/Nairobi')`;
    await db`INSERT INTO scenarios (id, site_id, name) VALUES (${scenario}, ${site}, 'Fixture')`;
    await db`INSERT INTO procurement_rfqs (id, organization_id, scenario_id, title, status, evaluation_currency, lines, created_by, closes_at)
      VALUES (${rfq}, ${org}, ${scenario}, 'Fixture', 'issued', 'KES', '[]', 'owner', now() + interval '30 days')`;
    await db.unsafe('GRANT USAGE ON SCHEMA public, auth TO authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated');
  });
  afterAll(async () => {
    await db`DELETE FROM organizations WHERE id IN (${org}, ${foreign})`; await db.end();
  });
  it("creates an invitation and its attributable audit atomically", async () => {
    expect(await execute(invitationWrite({ id: invite, organizationId: org, rfqId: rfq, supplierEmail: "supplier@example.test",
      tokenHash, expiresAt: new Date(Date.now() + 86400000), authUserId: "owner" }))).toHaveLength(1);
    expect(await db`SELECT id FROM audit_events WHERE subject_id = ${invite} AND action = 'supplier.invite'`).toHaveLength(1);
  });
  it("consumes one invitation once under concurrent deliveries", async () => {
    const write = () => execute(quotationWrite({ invitationId: invite, tokenHash, supplierEmail: "supplier@example.test", supplierId: "supplier",
      currency: "KES", validUntil: "2030-01-01", leadTimeDays: 10, warrantyYears: 5, quote: { cost: 100 } }));
    const results = await Promise.all(Array.from({ length: 8 }, write));
    expect(results.reduce((n, rows) => n + rows.length, 0)).toBe(1);
    expect(await db`SELECT id FROM supplier_quotes WHERE rfq_id = ${rfq}`).toHaveLength(1);
  });
  it("rolls back invitation consumption when quotation insertion fails", async () => {
    const second = crypto.randomUUID();
    await execute(invitationWrite({ id: second, organizationId: org, rfqId: rfq, supplierEmail: "other@example.test", tokenHash: "b".repeat(64),
      expiresAt: new Date(Date.now() + 86400000), authUserId: "owner" }));
    await expect(execute(quotationWrite({ invitationId: second, tokenHash: "b".repeat(64), supplierEmail: "other@example.test", supplierId: "supplier",
      currency: "KES", validUntil: "2030-01-01", leadTimeDays: 10, warrantyYears: 5, quote: {} }))).rejects.toMatchObject({ code: "23505" });
    expect((await db`SELECT status FROM supplier_invitations WHERE id = ${second}`)[0].status).toBe("pending");
  });
  it("closes only expired deadlines, preserving old RFQs whose deadline is future or unset", async () => {
    const expired = crypto.randomUUID(), noDeadline = crypto.randomUUID();
    await db`UPDATE procurement_rfqs SET created_at = now() - interval '60 days' WHERE id = ${rfq}`;
    await db`INSERT INTO procurement_rfqs (id, organization_id, scenario_id, title, status, evaluation_currency, lines, created_by, closes_at)
      VALUES (${expired}, ${org}, ${scenario}, 'Expired', 'issued', 'KES', '[]', 'owner', now() - interval '1 day'),
      (${noDeadline}, ${org}, ${scenario}, 'No deadline', 'issued', 'KES', '[]', 'owner', NULL)`;
    const closed = await execute(expiredRfqWrite()); expect(closed.map(row => row.id)).toContain(expired);
    expect(closed.map(row => row.id)).not.toContain(rfq); expect(closed.map(row => row.id)).not.toContain(noDeadline);
    expect(await execute(expiredRfqWrite())).toHaveLength(0);
  });
  it("rechecks deadlines inside the write even after an earlier authorization read", async () => {
    await db`UPDATE procurement_rfqs SET closes_at = now() - interval '1 second' WHERE id = ${rfq}`;
    expect(await execute(invitationWrite({ id: crypto.randomUUID(), organizationId: org, rfqId: rfq, supplierEmail: "late@example.test",
      tokenHash: "c".repeat(64), expiresAt: new Date(Date.now() + 86400000), authUserId: "owner" }))).toHaveLength(0);
  });
  it("does not recurse and fences members, viewers and invited suppliers under a non-bypass role", async () => {
    const as = async (user: string, check: (tx: postgres.TransactionSql) => Promise<void>) => db.begin(async tx => {
      await tx.unsafe('SET LOCAL ROLE authenticated'); await tx`SELECT set_config('test.auth_user', ${user}, true)`;
      await check(tx);
    });
    await as("owner", async tx => {
      expect(await tx`SELECT id FROM organizations`).toHaveLength(1);
      expect(await tx`SELECT auth_user_id FROM organization_members`).toHaveLength(2);
      expect(await tx`UPDATE sites SET name = 'Owned fixture' WHERE id = ${site} RETURNING id`).toHaveLength(1);
    });
    await as("viewer", async tx => {
      expect(await tx`SELECT id FROM sites`).toHaveLength(1);
      expect(await tx`UPDATE sites SET name = 'Forbidden' WHERE id = ${site} RETURNING id`).toHaveLength(0);
      expect(await tx`DELETE FROM sites WHERE id = ${site} RETURNING id`).toHaveLength(0);
    });
    await as("outsider", async tx => { expect(await tx`SELECT id FROM sites`).toHaveLength(0); expect(await tx`SELECT id FROM supplier_quotes`).toHaveLength(0); });
    await as("supplier", async tx => {
      expect(await tx`SELECT id FROM supplier_quotes`).toHaveLength(1);
      expect(await tx`UPDATE supplier_quotes SET currency = 'USD' RETURNING id`).toHaveLength(0);
      expect(await tx`SELECT id FROM supplier_invitations`).toHaveLength(0);
    });
    await db`UPDATE organizations SET deleted_at = now() WHERE id = ${org}`;
    await as("supplier", async tx => { expect(await tx`SELECT id FROM supplier_quotes`).toHaveLength(0); });
  });
});
