import { beforeAll, beforeEach, afterEach, afterAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
const url = process.env.LOCAL_POSTGRES_URL;
const local = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));
const mocks = vi.hoisted(() => ({ database: {} as Record<string, unknown>, auth: vi.fn(), context: vi.fn(), actor: vi.fn(), catalog: vi.fn() }));
vi.mock("@/db", () => ({ db: () => mocks.database }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/features/workspace/sizing-catalog-source", () => ({ loadSizingCatalog: mocks.catalog }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn() } }));
import { saveEquipmentProfile } from "./actions";

// Only disposable loopback databases are accepted. This never uses DATABASE_URL.
describe.skipIf(!local)("private equipment storage on disposable PostgreSQL", () => {
  const connection = postgres(local ? url! : "postgresql://unused:unused@localhost/unused", { max: 10 });
  const dialect = new PgDialect();
  let organizationId: string;
  beforeAll(() => {
    const orm = drizzle(connection);
    mocks.database = { select: orm.select.bind(orm), insert: orm.insert.bind(orm), execute: (query: SQL) => query,
      batch: async (queries: Array<{ toSQL: () => { sql: string; params: unknown[] } } | SQL>) => connection.begin(async transaction => {
        const results = [];
        for (const query of queries) {
          const built = "toSQL" in query ? query.toSQL() : dialect.sqlToQuery(query);
          results.push(await transaction.unsafe(built.sql, built.params as Parameters<typeof connection.unsafe>[1]));
        }
        return results;
      }) };
  });
  beforeEach(async () => {
    organizationId = crypto.randomUUID();
    await connection`INSERT INTO organizations(id,name) VALUES (${organizationId},'Disposable equipment fixture')`;
    mocks.auth.mockResolvedValue({ data: { user: { id: "equipment-fixture-user", emailVerified: true } } });
    mocks.context.mockResolvedValue({ organization: { id: organizationId }, degraded: false });
    mocks.actor.mockResolvedValue({ authUserId: "equipment-fixture-user", organizationId, role: "owner", planTier: "free" });
    mocks.catalog.mockResolvedValue(DEFAULT_SIZING_CATALOG);
  });
  afterEach(async () => { await connection`DELETE FROM organizations WHERE id=${organizationId}`; });
  afterAll(() => connection.end());
  const request = () => ({ region: "KE", submission: { kind: "panel", expectedCatalogVersion: DEFAULT_SIZING_CATALOG.version, revisionOf: null,
    effectiveFrom: "2026-10-01", datasheetUrl: "https://example.com/panel-fixture.pdf", product: { brand: "Fixture", model: "500W", watts: 500, vmpV: 40, vocV: 48, impA: 12.5, iscA: 14, gammaFracPerC: -0.003, vocTemperatureCoeffFracPerC: -0.0028, price: 10000 } } });
  it("commits a tenant snapshot and audit together without touching the global catalog", async () => {
    const global = await connection`SELECT count(*) AS count FROM sizing_catalogs WHERE organization_id IS NULL`;
    expect((await saveEquipmentProfile(request())).savedId).toBeDefined();
    const rows = await connection`SELECT panels FROM sizing_catalogs WHERE organization_id=${organizationId}`;
    expect(rows).toHaveLength(1); expect(rows[0].panels.at(-1).profile.revision).toBe(1);
    expect(await connection`SELECT id FROM audit_events WHERE organization_id=${organizationId} AND action='equipment.profile.saved'`).toHaveLength(1);
    expect((await connection`SELECT count(*) AS count FROM sizing_catalogs WHERE organization_id IS NULL`)[0].count).toBe(global[0].count);
  });
  it("admits one concurrent successor and one audit, with a conflict for the second editor", async () => {
    const results = await Promise.all([saveEquipmentProfile(request()), saveEquipmentProfile(request())]);
    expect(results.filter(result => result.savedId)).toHaveLength(1); expect(results.filter(result => result.error?.includes("Reload"))).toHaveLength(1);
    expect(await connection`SELECT id FROM sizing_catalogs WHERE organization_id=${organizationId}`).toHaveLength(1);
    expect(await connection`SELECT id FROM audit_events WHERE organization_id=${organizationId}`).toHaveLength(1);
  });

  it("allows only clean verified attachments from the same workspace", async () => {
    const assetId = crypto.randomUUID();
    const other = crypto.randomUUID();
    await connection`INSERT INTO organizations(id,name) VALUES (${other},'Foreign attachment fixture')`;
    await connection`INSERT INTO uploaded_assets(id,organization_id,object_key,file_name,content_type,byte_size,uploaded_by,scan_status,scan_verified_at)
      VALUES (${assetId},${other},${'fixture/' + assetId},'fixture.pdf','application/pdf',100,'fixture-user','clean',now())`;
    const input = { ...request(), submission: { ...request().submission, datasheetUrl: "", datasheetAssetId: assetId } };
    try {
      expect((await saveEquipmentProfile(input)).error).toContain("verified clean");
      await connection`UPDATE uploaded_assets SET organization_id=${organizationId},scan_status='pending',scan_verified_at=NULL WHERE id=${assetId}`;
      expect((await saveEquipmentProfile(input)).error).toContain("verified clean");
      await connection`UPDATE uploaded_assets SET scan_status='clean',scan_verified_at=now() WHERE id=${assetId}`;
      expect((await saveEquipmentProfile(input)).savedId).toBeDefined();
      const rows = await connection`SELECT panels FROM sizing_catalogs WHERE organization_id=${organizationId}`;
      expect(rows[0].panels.at(-1).profile).toMatchObject({ datasheetAssetId: assetId, datasheetUrl: null });
    } finally { await connection`DELETE FROM organizations WHERE id=${other}`; }
  });
  it("rolls back the equipment snapshot if audit publication fails", async () => {
    await connection.unsafe(`CREATE FUNCTION equipment_fixture_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='equipment.profile.saved' THEN RAISE EXCEPTION 'audit fixture'; END IF; RETURN NEW; END $$`);
    await connection.unsafe('CREATE TRIGGER equipment_fixture_audit_failure BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION equipment_fixture_audit_failure()');
    try {
      expect((await saveEquipmentProfile(request())).savedId).toBeUndefined();
      expect(await connection`SELECT id FROM sizing_catalogs WHERE organization_id=${organizationId}`).toHaveLength(0);
    } finally { await connection.unsafe('DROP TRIGGER equipment_fixture_audit_failure ON audit_events; DROP FUNCTION equipment_fixture_audit_failure()'); }
  });
});
