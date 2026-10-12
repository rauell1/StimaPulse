import { beforeAll, beforeEach, afterEach, afterAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { defaultDraft } from "./plan-draft";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
import { PLANS } from "@/lib/billing/plans";
const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks = vi.hoisted(() => ({ database: {} as Record<string, unknown>, auth: vi.fn(), context: vi.fn(), actor: vi.fn(), catalog: vi.fn(), dispatch: vi.fn(), recovery: vi.fn() }));
vi.mock("@/db", () => ({ db: () => mocks.database }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("./queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("./sizing-catalog-source", () => ({ loadSizingCatalog: mocks.catalog }));
vi.mock("./calculation-dispatch", () => ({ dispatchCalculation: mocks.dispatch }));
vi.mock("./run-kickoff", () => ({ scheduleAuthoritativeRunRecovery: mocks.recovery }));
vi.mock("@/lib/jobs/run-recovery", () => ({ expireStalledRuns: vi.fn(), terminateRun: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/observability/telemetry", () => ({ emitTelemetry: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
import { calculateScenarioAction } from "./scenario-actions";

describe.skipIf(!local)("save and calculate on disposable PostgreSQL", () => {
  const connection = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 12 });
  const dialect = new PgDialect();
  let org: string, site: string, user: string;
  beforeAll(() => {
    const orm = drizzle(connection);
    mocks.database = { select: orm.select.bind(orm), insert: orm.insert.bind(orm), update: orm.update.bind(orm), execute: (query: SQL) => query,
      batch: async (queries: Array<{ toSQL: () => { sql: string; params: unknown[] } } | SQL>) => connection.begin(async transaction => {
        const results = [];
        for (const query of queries) { const built = "toSQL" in query ? query.toSQL() : dialect.sqlToQuery(query); results.push(await transaction.unsafe(built.sql, built.params as Parameters<typeof connection.unsafe>[1])); }
        return results;
      }) };
  });
  beforeEach(async () => {
    vi.clearAllMocks(); org = crypto.randomUUID(); site = crypto.randomUUID(); user = crypto.randomUUID();
    await connection`INSERT INTO organizations(id,name) VALUES (${org},'Calculation fixture')`;
    await connection`INSERT INTO organization_members(organization_id,auth_user_id,role) VALUES (${org},${user},'owner')`;
    await connection`INSERT INTO sites(id,organization_id,name,country_code,timezone) VALUES (${site},${org},'Fixture site','KE','Africa/Nairobi')`;
    mocks.auth.mockResolvedValue({ data: { user: { id: user } } }); mocks.context.mockResolvedValue({ organization: { id: org } });
    mocks.actor.mockResolvedValue({ authUserId: user, organizationId: org, role: "owner", planTier: "free", planExpiresAt: null });
    mocks.catalog.mockResolvedValue(DEFAULT_SIZING_CATALOG); mocks.dispatch.mockReturnValue("qstash");
  });
  afterEach(async () => { await connection`DELETE FROM organizations WHERE id=${org}`; });
  afterAll(() => connection.end());
  function form(scenarioId?: string, patch = {}) {
    const data = new FormData(); data.set("siteId", site); data.set("name", "One-click fixture"); data.set("draft", JSON.stringify({ ...defaultDraft(), ...patch }));
    data.set("draftKey", scenarioId ? `scenario:${scenarioId}` : `new:${site}`); if (scenarioId) data.set("scenarioId", scenarioId);
    data.set("tariffReviewed", "on"); data.set("tariffSourceUrl", "https://example.com/tariff-fixture"); data.set("tariffReviewedAt", new Date().toISOString().slice(0, 10)); data.set("tariffEffectiveFrom", "2026-10-01"); data.set("tariffEffectiveTo", ""); return data;
  }
  async function saved() { return (await connection`SELECT id,active_assumption_set_id FROM scenarios WHERE site_id=${site}`)[0]; }
  it("stores inputs, preview, queued server run, audit, quotas and outbox before dispatch", async () => {
    await expect(calculateScenarioAction({}, form())).rejects.toThrow("&calculating=1");
    const scenario = await saved(); expect(scenario).toBeDefined();
    const runs = await connection`SELECT authority,status,inputs FROM calculation_runs WHERE scenario_id=${scenario.id} ORDER BY authority`;
    expect(runs.map(row => [row.authority, row.status])).toEqual([["authoritative", "queued"], ["preview", "succeeded"]]);
    expect(runs[0].inputs.tariff.evidence.reviewedBy).toBe(user);
    expect(await connection`SELECT id FROM job_outbox WHERE organization_id=${org}`).toHaveLength(1);
    expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(2);
    expect(mocks.dispatch).toHaveBeenCalledTimes(1);
  });
  it("rejects missing/stale evidence and unauthorized actors without creating records", async () => {
    const invalid = form(); invalid.delete("tariffReviewed"); expect((await calculateScenarioAction({}, invalid)).error).toContain("electricity prices");
    const stale = form(); stale.set("tariffReviewedAt", "2020-01-01"); expect((await calculateScenarioAction({}, stale)).error).toContain("electricity prices");
    mocks.actor.mockResolvedValue({ authUserId: user, organizationId: org, role: "viewer", planTier: "free" });
    expect((await calculateScenarioAction({}, form())).error).toContain("permission");
    expect(await connection`SELECT id FROM scenarios WHERE site_id=${site}`).toHaveLength(0); expect(mocks.dispatch).not.toHaveBeenCalled();
  });
  it("reuses an active calculation without extra versions, quota or queue jobs", async () => {
    await expect(calculateScenarioAction({}, form())).rejects.toThrow("&calculating=1");
    const scenario = await saved();
    await expect(calculateScenarioAction({}, form())).rejects.toThrow("&calculating=1");
    await expect(calculateScenarioAction({}, form(scenario.id))).rejects.toThrow("&calculating=1");
    expect(await connection`SELECT id FROM assumption_sets WHERE scenario_id=${scenario.id}`).toHaveLength(1);
    expect(await connection`SELECT id FROM calculation_runs WHERE scenario_id=${scenario.id} AND authority='authoritative'`).toHaveLength(1);
    expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(2);
  });
  it("opens completed matching results and creates a new version for changed inputs", async () => {
    await expect(calculateScenarioAction({}, form())).rejects.toThrow("&calculating=1"); const scenario = await saved();
    await connection`UPDATE calculation_runs SET status='succeeded',outputs='{}'::jsonb WHERE scenario_id=${scenario.id} AND authority='authoritative'`;
    await expect(calculateScenarioAction({}, form(scenario.id))).rejects.toThrow(`/workspace/projects/${scenario.id}/report/`);
    await expect(calculateScenarioAction({}, form(scenario.id, { dailyLoadKwh: 42 }))).rejects.toThrow("&calculating=1");
    expect(await connection`SELECT id FROM assumption_sets WHERE scenario_id=${scenario.id}`).toHaveLength(2);
    expect(await connection`SELECT id FROM calculation_runs WHERE scenario_id=${scenario.id} AND authority='authoritative'`).toHaveLength(2);
  });
  it("admits only one calculation for simultaneous submissions", async () => {
    const results = await Promise.allSettled([calculateScenarioAction({}, form()), calculateScenarioAction({}, form())]);
    expect(results.every(result => result.status === "rejected" && String(result.reason).includes("&calculating=1"))).toBe(true);
    const scenario = await saved(); expect(await connection`SELECT id FROM assumption_sets WHERE scenario_id=${scenario.id}`).toHaveLength(1);
    expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(2);
    expect(await connection`SELECT id FROM job_outbox WHERE organization_id=${org}`).toHaveLength(1);
  });
  it("rolls back the whole assessment if the calculation allowance is exhausted", async () => {
    await connection`INSERT INTO usage_counters(organization_id,resource,"window",used) VALUES (${org},'authoritative-run',${new Date().toISOString().slice(0, 10)},${PLANS.free.calculationsPerDay})`;
    expect((await calculateScenarioAction({}, form())).error).toContain("allowance");
    expect(await connection`SELECT id FROM scenarios WHERE site_id=${site}`).toHaveLength(0);
    expect(await connection`SELECT id FROM job_outbox WHERE organization_id=${org}`).toHaveLength(0);
    expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(0);
  });

  it("retries a failed calculation against the same saved assumptions", async () => {
    await expect(calculateScenarioAction({}, form())).rejects.toThrow("&calculating=1"); const scenario = await saved();
    await connection`UPDATE calculation_runs SET status='failed' WHERE scenario_id=${scenario.id} AND authority='authoritative'`;
    await expect(calculateScenarioAction({}, form(scenario.id))).rejects.toThrow("&calculating=1");
    expect(await connection`SELECT id FROM assumption_sets WHERE scenario_id=${scenario.id}`).toHaveLength(1);
    expect(await connection`SELECT id FROM calculation_runs WHERE scenario_id=${scenario.id} AND authority='authoritative'`).toHaveLength(2);
    expect(await connection`SELECT id FROM job_outbox WHERE organization_id=${org}`).toHaveLength(2);
  });
  it("rolls back daily reservations as well when the monthly allowance is exhausted", async () => {
    await connection`INSERT INTO usage_counters(organization_id,resource,"window",used) VALUES (${org},'plan-run',${new Date().toISOString().slice(0, 7) + '-01'},${PLANS.free.calculationsPerMonth})`;
    expect((await calculateScenarioAction({}, form())).error).toContain("allowance");
    expect(await connection`SELECT id FROM scenarios WHERE site_id=${site}`).toHaveLength(0);
    expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(0);
    expect(await connection`SELECT used FROM usage_counters WHERE organization_id=${org} AND resource='authoritative-run'`).toHaveLength(0);
  });
  it("rolls back queued jobs and saved assumptions if the final audit write fails", async () => {
    await connection.unsafe(`CREATE FUNCTION calculate_fixture_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='run.request-authoritative' AND NEW.organization_id='${org}'::uuid THEN RAISE EXCEPTION 'audit fixture'; END IF; RETURN NEW; END $$`);
    await connection.unsafe('CREATE TRIGGER calculate_fixture_audit_failure BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION calculate_fixture_audit_failure()');
    try {
      expect((await calculateScenarioAction({}, form())).error).toBeDefined();
      expect(await connection`SELECT id FROM scenarios WHERE site_id=${site}`).toHaveLength(0);
      expect(await connection`SELECT id FROM job_outbox WHERE organization_id=${org}`).toHaveLength(0);
      expect(await connection`SELECT id FROM usage_reservations WHERE organization_id=${org}`).toHaveLength(0);
      expect(mocks.dispatch).not.toHaveBeenCalled();
    } finally { await connection.unsafe('DROP TRIGGER calculate_fixture_audit_failure ON audit_events; DROP FUNCTION calculate_fixture_audit_failure()'); }
  });
  it("does not accept another organization's site", async () => {
    const data = form(); data.set("siteId", crypto.randomUUID());
    expect((await calculateScenarioAction({}, data)).error).toContain("site was not found"); expect(await connection`SELECT id FROM scenarios WHERE site_id=${site}`).toHaveLength(0);
  });
});
