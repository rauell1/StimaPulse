import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";

const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks = vi.hoisted(() => ({ execute: vi.fn(), select: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute, select: mocks.select }) }));

import { activatePlan, requestUpgrade } from "./service";
import { paymentInput } from "./input";
import { usageReservationQuery } from "@/lib/security/reservations";
import { monthWindow } from "./plans";

describe.skipIf(!local)("retired plans on disposable PostgreSQL", () => {
  const database = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 20 });
  const dialect = new PgDialect();
  const execute = async (query: SQL, connection: typeof database | postgres.TransactionSql = database) => {
    const built = dialect.sqlToQuery(query);
    return connection.unsafe(built.sql, built.params as Parameters<typeof database.unsafe>[1]);
  };
  let org: string;
  let owner: string;

  const payment = (planTier: "free" | "pro" = "pro") => {
    const form = new FormData();
    for (const [key, value] of Object.entries({
      orgId: org,
      requestId: "",
      planTier,
      expiresAt: planTier === "free" ? "" : "2099-12-31",
      paymentReference: "M-PESA:ABC123",
      amount: "5000.25",
      currency: "KES",
      paymentConfirmed: "on",
    })) form.set(key, value);
    return paymentInput(form);
  };

  beforeAll(async () => {
    await database.unsafe('CREATE SCHEMA IF NOT EXISTS neon_auth; CREATE TABLE IF NOT EXISTS neon_auth."user" (id uuid PRIMARY KEY,email text NOT NULL,"emailVerified" boolean NOT NULL DEFAULT false)');
    const orm = drizzle(database);
    mocks.select.mockImplementation(orm.select.bind(orm));
    mocks.execute.mockImplementation(async (query: SQL) => ({ rows: await execute(query) }));
  });

  beforeEach(async () => {
    org = crypto.randomUUID();
    owner = crypto.randomUUID();
    await database`INSERT INTO organizations(id,name) VALUES (${org},'Free access test')`;
    await database`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES (${org},${owner},'owner')`;
    await database`INSERT INTO neon_auth."user"(id,email,"emailVerified") VALUES (${owner},${owner + "@example.test"},true)`;
  });

  afterEach(async () => {
    await database`DELETE FROM organizations WHERE id=${org}`;
    await database`DELETE FROM neon_auth."user" WHERE id=${owner}`;
    vi.unstubAllEnvs();
  });
  afterAll(async () => { await database.end(); });

  it("rejects paid requests and activations without changing billing records or access", async () => {
    await expect(requestUpgrade({ id: owner, email: `${owner}@example.test` }, org, "pro")).rejects.toThrow("All StimaPulse workspace features are free");
    await expect(activatePlan(payment(), "verified-admin")).rejects.toThrow("Paid plan activations are retired");
    expect(await database`SELECT id FROM plan_upgrade_requests WHERE organization_id=${org}`).toHaveLength(0);
    expect(await database`SELECT id FROM manual_plan_payments WHERE organization_id=${org}`).toHaveLength(0);
    expect((await database`SELECT plan_tier FROM organizations WHERE id=${org}`)[0].plan_tier).toBe("free");
  });

  it("lets administrators clear historical paid-tier data back to Free", async () => {
    await database`UPDATE organizations SET plan_tier='pro',plan_expires_at=now()+interval '1 year' WHERE id=${org}`;
    await activatePlan(payment("free"), "verified-admin");
    const row = (await database`SELECT plan_tier,plan_expires_at FROM organizations WHERE id=${org}`)[0];
    expect(row.plan_tier).toBe("free");
    expect(row.plan_expires_at).toBeNull();
    expect(await database`SELECT id FROM audit_events WHERE organization_id=${org} AND action='admin.organization.plan'`).toHaveLength(1);
  });

  it("enforces concurrent monthly reservations and rolls back an enclosing failed calculation", async () => {
    const window = monthWindow();
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 3, window))));
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(3);
    await expect(execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 3, window))).rejects.toThrow();
    expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='plan-run'`)[0].used).toBe(3);

    await expect(database.begin(async transaction => {
      await execute(usageReservationQuery(org, crypto.randomUUID(), "plan-run", 1, 4, window), transaction);
      throw new Error("fixture calculation insert failed");
    })).rejects.toThrow("calculation insert failed");
    expect((await database`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='plan-run'`)[0].used).toBe(3);
  });
});
