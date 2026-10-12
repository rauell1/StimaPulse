import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";
const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks = vi.hoisted(() => ({ execute: vi.fn(), select: vi.fn(), send: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute, select: mocks.select }) }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
import { requestUpgrade, activatePlan, reviewRequest } from "./service";
import { paymentInput } from "./input";
import { dispatchPlanNotifications } from "./notifications";
import { usageReservationQuery } from "@/lib/security/reservations";
import { effectivePlan } from "./plans";
import { resolveActor } from "@/lib/authz/membership";
import { currentLegalManifest } from "@/features/legal/service";
import { monthWindow } from "./plans";

describe.skipIf(!local)("manual plans on disposable PostgreSQL", () => {
  const database = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 20 });
  const dialect = new PgDialect();
  const execute = async (query: SQL, connection: typeof database | postgres.TransactionSql = database) => {
    const built = dialect.sqlToQuery(query);
    return connection.unsafe(built.sql, built.params as Parameters<typeof database.unsafe>[1]);
  };
  let org: string, other: string, owner: string, member: string;
  const principal = () => ({ id: owner, email: `${owner}@example.test` });
  const payment = (requestId = "", reference = crypto.randomUUID(), expiresAt = "2099-12-31") => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ orgId: org, requestId, planTier: "pro", expiresAt, paymentReference: reference, amount: "5000.25", currency: "KES", paymentConfirmed: "on" })) form.set(key, value);
    return paymentInput(form);
  };
  beforeAll(async () => {
    // This fixture is local-only. Production auth tables are never modified.
    await database.unsafe('CREATE SCHEMA IF NOT EXISTS neon_auth; CREATE TABLE IF NOT EXISTS neon_auth."user" (id uuid PRIMARY KEY,email text NOT NULL,"emailVerified" boolean NOT NULL DEFAULT false)');
    const orm = drizzle(database);
    mocks.select.mockImplementation(orm.select.bind(orm));
    mocks.execute.mockImplementation(async (query: SQL) => ({ rows: await execute(query) }));
  });
  beforeEach(async () => {
    vi.stubEnv("LEGAL_OPERATOR_TYPE", "individual"); vi.stubEnv("LEGAL_OPERATOR_NAME", "Integration test operator"); vi.stubEnv("LEGAL_OPERATOR_ADDRESS", "Disposable test address"); vi.stubEnv("LEGAL_CONTACT_EMAIL", "legal@example.test");

    org = crypto.randomUUID(); other = crypto.randomUUID(); owner = crypto.randomUUID(); member = crypto.randomUUID();
    await database`INSERT INTO organizations(id,name) VALUES (${org},'Plan test'),(${other},'Foreign plan test')`;
    await database`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES (${org},${owner},'owner'),(${org},${member},'member')`;
    await database`INSERT INTO neon_auth."user"(id,email,"emailVerified") VALUES (${owner},${principal().email},true),(${member},${member + '@example.test'},true)`;
    await database`INSERT INTO platform_audit_events(auth_user_id,action,metadata) VALUES(${owner},'legal.terms.accepted',${JSON.stringify({ manifestHash: currentLegalManifest().hash })}::jsonb)`;
    mocks.send.mockReset(); mocks.send.mockResolvedValue({ status: "sent", id: "local-provider-id" });
  });
  afterEach(async () => {
    await database`DELETE FROM platform_audit_events WHERE auth_user_id IN (${owner},${member})`;
    await database`DELETE FROM organizations WHERE id IN (${org},${other})`;
    await database`DELETE FROM neon_auth."user" WHERE id IN (${owner},${member})`;
  });
  afterAll(async () => { vi.unstubAllEnvs(); await database.end(); });

  it("blocks unpaid requests and paid activation without a current owner receipt, then allows re-review", async () => {
    await database`DELETE FROM platform_audit_events WHERE auth_user_id=${owner}`;
    await expect(requestUpgrade(principal(), org, "pro")).rejects.toThrow("Account settings");
    await expect(activatePlan(payment(), "verified-admin")).rejects.toThrow("current terms");
    expect((await database`SELECT count(*)::int AS n FROM manual_plan_payments WHERE organization_id=${org}`)[0].n).toBe(0);
    await database`INSERT INTO platform_audit_events(auth_user_id,action,metadata) VALUES(${owner},'legal.terms.accepted',${JSON.stringify({manifestHash:"stale"})}::jsonb)`;
    await expect(requestUpgrade(principal(), org, "pro")).rejects.toThrow("Account settings");
    await database`INSERT INTO platform_audit_events(auth_user_id,action,metadata) VALUES(${owner},'legal.terms.accepted',${JSON.stringify({manifestHash:currentLegalManifest().hash})}::jsonb)`;
    const id = await requestUpgrade(principal(), org, "pro"); await activatePlan(payment(id), "verified-admin");
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("pro");
  });

  it("does not approve an earlier request after documents change until the requester reviews again", async () => {
    const id = await requestUpgrade(principal(), org, "pro");
    vi.stubEnv("LEGAL_OPERATOR_NAME", "Updated test operator");
    await expect(activatePlan(payment(id), "verified-admin")).rejects.toThrow("current terms");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("pending");
    expect((await database`SELECT count(*)::int AS n FROM manual_plan_payments WHERE organization_id=${org}`)[0].n).toBe(0);
    await database`INSERT INTO platform_audit_events(auth_user_id,action,metadata) VALUES(${owner},'legal.terms.accepted',${JSON.stringify({manifestHash:currentLegalManifest().hash})}::jsonb)`;
    await activatePlan(payment(id), "verified-admin");
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("pro");
  });

  it("preserves cancellation and Free downgrade when operator setup is unavailable", async () => {
    const first = await requestUpgrade(principal(), org, "pro");
    await activatePlan(payment(first), "verified-admin");
    const id = await requestUpgrade(principal(), org, "pro");
    vi.stubEnv("LEGAL_OPERATOR_NAME", "");
    await reviewRequest(id, owner, "cancelled", org);
    await activatePlan({ ...payment(), planTier: "free" }, "verified-admin");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("cancelled");
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("free");
  });

  it("saves one concurrent request and queues both administrator notifications once", async () => {
    const results = await Promise.allSettled([requestUpgrade(principal(), org, "pro"), requestUpgrade(principal(), org, "pro")]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(await database`SELECT id FROM plan_upgrade_requests WHERE organization_id=${org}`).toHaveLength(1);
    const emails = await database`SELECT recipient FROM plan_email_outbox WHERE organization_id=${org} ORDER BY recipient`;
    expect(emails.map(row => row.recipient)).toEqual(["info@rauell.systems", "royokola3@gmail.com"]);
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("free");
  });
  it("denies foreign organizations and ordinary members", async () => {
    await expect(requestUpgrade(principal(), other, "pro")).rejects.toThrow("Only");
    await expect(requestUpgrade({ id: member, email: `${member}@example.test` }, org, "pro")).rejects.toThrow("Only");
    expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org}`).toHaveLength(0);
  });
  it("activates the exact paid plan, immutable receipt, audit and confirmation together", async () => {
    const id = await requestUpgrade(principal(), org, "pro");
    const event = await activatePlan(payment(id), "verified-admin");
    const receipt = (await database`SELECT * FROM manual_plan_payments WHERE id=${event}`)[0];
    expect(receipt.amount_minor).toBe("500025");
    expect(receipt.confirmed_by).toBe("verified-admin");
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("pro");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("approved");
    expect(await database`SELECT id FROM audit_events WHERE subject_id=${event}`).toHaveLength(1);
    expect((await database`SELECT recipient FROM plan_email_outbox WHERE kind='plan-confirmed' AND event_id=${event}`)[0].recipient).toBe(principal().email);
  });
  it("rolls back plan, payment, request and confirmation when the audit cannot commit", async () => {
    const id = await requestUpgrade(principal(), org, "pro");
    await database.unsafe(`CREATE FUNCTION plan_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.organization_id='${org}'::uuid THEN RAISE EXCEPTION 'fixture audit unavailable'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER plan_test_audit_failure BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION plan_test_audit_failure()`);
    try {
      await expect(activatePlan(payment(id), "verified-admin")).rejects.toThrow("fixture audit unavailable");
      expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("free");
      expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("pending");
      expect(await database`SELECT id FROM manual_plan_payments WHERE organization_id=${org}`).toHaveLength(0);
      expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org} AND kind='plan-confirmed'`).toHaveLength(0);
    } finally { await database.unsafe('DROP TRIGGER plan_test_audit_failure ON audit_events; DROP FUNCTION plan_test_audit_failure()'); }
  });
  it("resolves permanent Pro only for verified administrator members", async () => {
    vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", owner);
    vi.stubEnv("ADMIN_EMAILS", "royokola3@gmail.com,info@rauell.systems");
    for (const email of ["royokola3@gmail.com", "info@rauell.systems"]) {
      await database`UPDATE neon_auth."user" SET email=${email},"emailVerified"=true WHERE id=${owner}`;
      const actor = await resolveActor(owner, org);
      expect(actor?.permanentEnterpriseAccess).toBe(true);
      expect(effectivePlan(actor!)).toBe("pro");
      expect(await resolveActor(owner, other)).toBeNull();
      await database`UPDATE neon_auth."user" SET "emailVerified"=false WHERE id=${owner}`;
      expect((await resolveActor(owner, org))?.permanentEnterpriseAccess).toBe(false);
    }
    await database`UPDATE neon_auth."user" SET "emailVerified"=true WHERE id=${owner}`;
    vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", member);
    expect((await resolveActor(owner, org))?.permanentEnterpriseAccess).toBe(false);
    vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", "");
    expect((await resolveActor(owner, org))?.permanentEnterpriseAccess).toBe(false);
    vi.unstubAllEnvs();
  });
  it("requires a renewal to extend the paid period without prematurely approving its request", async () => {
    await activatePlan(payment(), "verified-admin");
    const id = await requestUpgrade(principal(), org, "pro");
    await expect(activatePlan(payment(id), "verified-admin")).rejects.toThrow("renewal");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("pending");
    expect(await database`SELECT id FROM manual_plan_payments WHERE organization_id=${org}`).toHaveLength(1);
    await activatePlan(payment(id, crypto.randomUUID(), "2100-01-31"), "verified-admin");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("approved");
    expect(await database`SELECT id FROM manual_plan_payments WHERE organization_id=${org}`).toHaveLength(2);
    await dispatchPlanNotifications();
    const confirmation = mocks.send.mock.calls.find(([input]) => input.to === principal().email);
    expect(confirmation?.[0].text).toContain("Nairobi time");
    expect(confirmation?.[0].html).toContain("cid:stimapulse");
  });
  it("rolls back duplicate payment references and can fulfill a legacy Enterprise request as Pro", async () => {
    const reference = crypto.randomUUID(); await activatePlan(payment("", reference), "verified-admin");
    const id = await requestUpgrade(principal(), org, "pro");
    await expect(activatePlan(payment(id, reference), "verified-admin")).rejects.toThrow();
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("pending");
    await database`UPDATE plan_upgrade_requests SET requested_plan='enterprise' WHERE id=${id}`;
    await database`UPDATE organizations SET plan_expires_at=now()-interval '1 day' WHERE id=${org}`;
    await activatePlan(payment(id), "verified-admin");
    expect((await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status).toBe("approved");
    expect(await database`SELECT id FROM manual_plan_payments WHERE organization_id=${org}`).toHaveLength(2);
  });
  it("arbitrates concurrent approval and decline without two decisions", async () => {
    const id = await requestUpgrade(principal(), org, "pro");
    const decisions = await Promise.allSettled([activatePlan(payment(id), "verified-admin"), reviewRequest(id, "verified-admin", "declined")]);
    expect(decisions.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const status = (await database`SELECT status FROM plan_upgrade_requests WHERE id=${id}`)[0].status;
    const paid = await database`SELECT id FROM manual_plan_payments WHERE request_id=${id}`;
    expect(paid.length).toBe(status === "approved" ? 1 : 0);
  });
  it("limits cancelled/repeated requests per day without leaving an unnotified request", async () => {
    for (let index = 0; index < 3; index++) {
      const id = await requestUpgrade(principal(), org, "pro"); await reviewRequest(id, owner, "cancelled", org);
    }
    await expect(requestUpgrade(principal(), org, "pro")).rejects.toThrow();
    expect(await database`SELECT id FROM plan_upgrade_requests WHERE organization_id=${org}`).toHaveLength(3);
    expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org}`).toHaveLength(6);
  });
  it("enforces concurrent monthly reservations and shares usage across upgrades and expiry", async () => {
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 3, monthWindow()))));
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(3);
    await execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 100, monthWindow()));
    await expect(execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 3, monthWindow()))).rejects.toThrow();
    expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='plan-run'`)[0].used).toBe(4);
  });
  it("rolls back a monthly reservation when the enclosing calculation transaction fails", async () => {
    await expect(database.begin(async transaction => {
      await execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 3, monthWindow()), transaction);
      throw new Error("fixture calculation insert failed");
    })).rejects.toThrow("calculation insert failed");
    expect(await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='plan-run'`).toHaveLength(0);
  });
  it("sends each notice once despite concurrent cron workers", async () => {
    await requestUpgrade(principal(), org, "pro");
    await Promise.all([dispatchPlanNotifications(), dispatchPlanNotifications()]);
    expect(mocks.send).toHaveBeenCalledTimes(2);
    const recipients = mocks.send.mock.calls.map(([input]) => input.to).sort();
    expect(recipients).toEqual(["info@rauell.systems", "royokola3@gmail.com"]);
    expect(mocks.send.mock.calls.every(([input]) => input.idempotencyKey.startsWith("plan-notification/"))).toBe(true);
    await dispatchPlanNotifications(); expect(mocks.send).toHaveBeenCalledTimes(2);
  });
  it("retains failed deliveries for retry and stops outside the provider deduplication window", async () => {
    await requestUpgrade(principal(), org, "pro"); mocks.send.mockRejectedValue(new Error("provider unavailable"));
    const result = await dispatchPlanNotifications(); expect(result.failed).toBe(2);
    expect((await database`SELECT attempts,status FROM plan_email_outbox WHERE organization_id=${org}`)[0]).toMatchObject({ attempts: 1, status: "pending" });
    await database`UPDATE plan_email_outbox SET created_at=now()-interval '24 hours',next_attempt_at=now() WHERE organization_id=${org}`;
    const expired = await dispatchPlanNotifications(); expect(expired.needsAttention).toBe(2);
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });
  it("does not send queued personal confirmations to an unverified or removed member", async () => {
    await activatePlan(payment(), "verified-admin");
    await database`UPDATE neon_auth."user" SET "emailVerified"=false WHERE id=${owner}`;
    await dispatchPlanNotifications();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(await database`SELECT id FROM plan_email_outbox WHERE organization_id=${org}`).toHaveLength(0);
  });
  it("isolates customer reads, keeps the email queue private and denies direct billing writes", async () => {
    const id = await requestUpgrade(principal(), org, "pro");
    await database.unsafe('GRANT SELECT,INSERT,UPDATE,DELETE ON plan_upgrade_requests,manual_plan_payments,plan_email_outbox TO authenticated');
    const asOwner = async (query: string) => database.begin(async transaction => {
      await transaction`SELECT set_config('test.auth_user',${owner},true),set_config('request.jwt.claim.sub',${owner},true)`;
      await transaction.unsafe('SET LOCAL ROLE authenticated'); return transaction.unsafe(query);
    });
    expect(await asOwner(`SELECT id FROM plan_upgrade_requests WHERE id='${id}'`)).toHaveLength(1);
    expect(await asOwner(`SELECT id FROM plan_upgrade_requests WHERE organization_id='${other}'`)).toHaveLength(0);
    expect(await asOwner('SELECT id FROM plan_email_outbox')).toHaveLength(0);
    await expect(asOwner(`UPDATE plan_upgrade_requests SET status='approved' WHERE id='${id}' RETURNING id`)).resolves.toHaveLength(0);
    await expect(asOwner(`INSERT INTO manual_plan_payments(organization_id,payment_reference,amount_minor,currency,plan_tier,expires_at,confirmed_by) VALUES ('${org}','FAKE-PAYMENT','1','KES','pro',now()+interval '1 day','fake')`)).rejects.toThrow();
  });
});
