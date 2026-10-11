import { e2eMigrationUrl } from "../../scripts/e2e-database";
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  auditEvents,
  organizations,
  organizationMembers,
  sites,
  scenarios,
  marketDataRecords,
  optimizationStudies,
} from "./schema";

/**
 * Two-organization tenant-isolation test (Phase 4 exit criterion).
 *
 * Runs only when TEST_DATABASE_URL points at a disposable Neon branch -
 * never at production. Skipped otherwise so CI without database secrets
 * stays green. It exercises the exact join+filter pattern the scenario
 * queries use and proves a foreign-org scenario id resolves to nothing.
 */

const url = process.env.TEST_DATABASE_URL
  ? e2eMigrationUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)
  : undefined;

describe.skipIf(!url)("tenant isolation (integration)", () => {
  it("scenario reads never cross organizations", async () => {
    const db = drizzle({ client: neon(url!) });

    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const siteB = crypto.randomUUID();
    const scenarioA = crypto.randomUUID();
    const scenarioB = crypto.randomUUID();

    try {
      await db.batch([
        db.insert(organizations).values([
          { id: orgA, name: "iso-org-a" },
          { id: orgB, name: "iso-org-b" },
        ]),
        db.insert(organizationMembers).values([
          { organizationId: orgA, authUserId: "iso-user-a", role: "owner" },
          { organizationId: orgB, authUserId: "iso-user-b", role: "owner" },
        ]),
        db.insert(sites).values([
          { id: siteA, organizationId: orgA, name: "A HQ", countryCode: "KE", timezone: "Africa/Nairobi" },
          { id: siteB, organizationId: orgB, name: "B HQ", countryCode: "NG", timezone: "Africa/Lagos" },
        ]),
        db.insert(scenarios).values([
          { id: scenarioA, siteId: siteA, name: "A baseline" },
          { id: scenarioB, siteId: siteB, name: "B baseline" },
        ]),
      ]);

      // The org-scoped read pattern used by scenario-queries.ts:
      const readScoped = (organizationId: string, scenarioId: string) =>
        db
          .select({ id: scenarios.id })
          .from(scenarios)
          .innerJoin(sites, eq(scenarios.siteId, sites.id))
          .where(
            and(
              eq(scenarios.id, scenarioId),
              eq(sites.organizationId, organizationId),
              isNull(scenarios.deletedAt),
            ),
          )
          .limit(1);

      // Own rows resolve…
      expect(await readScoped(orgA, scenarioA)).toHaveLength(1);
      expect(await readScoped(orgB, scenarioB)).toHaveLength(1);
      // …foreign rows do not, in either direction.
      expect(await readScoped(orgA, scenarioB)).toHaveLength(0);
      expect(await readScoped(orgB, scenarioA)).toHaveLength(0);

      // Listing is likewise fenced.
      const listScoped = (organizationId: string) =>
        db
          .select({ id: scenarios.id })
          .from(scenarios)
          .innerJoin(sites, eq(scenarios.siteId, sites.id))
          .where(
            and(
              eq(sites.organizationId, organizationId),
              isNull(scenarios.deletedAt),
            ),
          )
          .orderBy(desc(scenarios.createdAt));
      const listA = await listScoped(orgA);
      expect(listA.map((r) => r.id)).toContain(scenarioA);
      expect(listA.map((r) => r.id)).not.toContain(scenarioB);
    } finally {
      // Cascade removes members, sites, scenarios.
      await db.delete(organizations).where(eq(organizations.id, orgA));
      await db.delete(organizations).where(eq(organizations.id, orgB));
    }
  }, 30_000);
});

describe.skipIf(!url)("approved tariff resolution (integration)", () => {
  it("resolves the newest approved tariff per market, fenced by organization", async () => {
    const db = drizzle({ client: neon(url!) });

    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();

    const record = (id: string, organizationId: string, countryCode: string, version: string, effectiveFrom: string, reviewStatus: string) => ({
      id,
      organizationId,
      type: "tariff",
      countryCode,
      version,
      effectiveFrom,
      sourceUrl: `https://example.test/${id}`,
      sourceTitle: `Tariff ${version}`,
      payload: { value: version === "2026-02" ? "40" : "32.5" },
      completeness: "complete",
      reviewStatus,
      reviewedBy: reviewStatus === "approved" ? "reviewer-1" : null,
      reviewedAt: reviewStatus === "approved" ? new Date() : null,
    });

    try {
      await db.batch([
        db.insert(organizations).values([
          { id: orgA, name: "tariff-org-a" },
          { id: orgB, name: "tariff-org-b" },
        ]),
        db.insert(marketDataRecords).values([
          // Org A: two approved KE tariffs (newer wins), one in-review, one NG.
          record("00000000-0000-4000-8000-000000000001", orgA, "KE", "2026-01", "2026-01-01", "approved"),
          record("00000000-0000-4000-8000-000000000002", orgA, "KE", "2026-02", "2026-02-01", "approved"),
          record("00000000-0000-4000-8000-000000000003", orgA, "KE", "2026-03", "2026-03-01", "in-review"),
          record("00000000-0000-4000-8000-000000000004", orgA, "NG", "2026-01", "2026-01-01", "approved"),
          // Org B: its own KE tariff - must not leak into org A.
          record("00000000-0000-4000-8000-000000000005", orgB, "KE", "2026-01", "2026-01-01", "approved"),
        ]),
      ]);

      // The org-scoped resolution pattern used by decision-platform/queries.ts:
      const resolve = async (organizationId: string) => {
        const rows = await db
          .select({
            countryCode: marketDataRecords.countryCode,
            payload: marketDataRecords.payload,
            version: marketDataRecords.version,
          })
          .from(marketDataRecords)
          .where(
            and(
              eq(marketDataRecords.organizationId, organizationId),
              eq(marketDataRecords.type, "tariff"),
              eq(marketDataRecords.reviewStatus, "approved"),
            ),
          )
          .orderBy(
            marketDataRecords.countryCode,
            desc(marketDataRecords.effectiveFrom),
            desc(marketDataRecords.createdAt),
          );
        const byCountry: Record<string, { value: string; version: string }> = {};
        for (const row of rows) {
          if (byCountry[row.countryCode]) continue;
          byCountry[row.countryCode] = {
            value: String((row.payload as { value?: unknown }).value ?? ""),
            version: row.version,
          };
        }
        return byCountry;
      };

      const resolvedA = await resolve(orgA);
      // Newest approved wins, in-review ignored, foreign org absent.
      expect(resolvedA.KE?.version).toBe("2026-02");
      expect(resolvedA.KE?.value).toBe("40");
      expect(resolvedA.NG?.version).toBe("2026-01");
      expect(Object.keys(resolvedA)).not.toContain("DE");

      const resolvedB = await resolve(orgB);
      expect(resolvedB.KE?.version).toBe("2026-01");
    } finally {
      await db.delete(organizations).where(eq(organizations.id, orgA));
      await db.delete(organizations).where(eq(organizations.id, orgB));
    }
  }, 30_000);
});

describe.skipIf(!url)("market data review history (integration)", () => {
  it("returns the audit trail per record, oldest first, fenced by organization", async () => {
    const db = drizzle({ client: neon(url!) });

    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    const recordId = crypto.randomUUID();
    const foreignRecordId = crypto.randomUUID();
    const fleetAssetId = crypto.randomUUID();

    try {
      await db.batch([
        db.insert(organizations).values([
          { id: orgA, name: "history-org-a" },
          { id: orgB, name: "history-org-b" },
        ]),
        db.insert(auditEvents).values([
          { organizationId: orgA, authUserId: "user-1", action: "market-data.submit", subjectType: "market_data_record", subjectId: recordId, createdAt: new Date("2026-08-01T10:00:00Z"), metadata: { actorName: "Ada" } },
          { organizationId: orgA, authUserId: "user-2", action: "market-data.reject", subjectType: "market_data_record", subjectId: recordId, createdAt: new Date("2026-08-02T10:00:00Z"), metadata: { actorName: "Grace" } },
          { organizationId: orgA, authUserId: "user-1", action: "market-data.resubmit", subjectType: "market_data_record", subjectId: recordId, createdAt: new Date("2026-08-03T10:00:00Z"), metadata: { actorName: "Ada" } },
          { organizationId: orgA, authUserId: "user-2", action: "market-data.approve", subjectType: "market_data_record", subjectId: recordId, createdAt: new Date("2026-08-04T10:00:00Z"), metadata: { actorName: "Grace" } },
          // A fleet asset create on the same org - a different subject type.
          { organizationId: orgA, authUserId: "user-1", action: "fleet.create", subjectType: "fleet_asset", subjectId: fleetAssetId, createdAt: new Date("2026-08-05T10:00:00Z"), metadata: { actorName: "Ada" } },
          // Foreign org: same subject id must not leak into org A's trail.
          { organizationId: orgB, authUserId: "user-9", action: "market-data.approve", subjectType: "market_data_record", subjectId: foreignRecordId, createdAt: new Date("2026-08-04T10:00:00Z"), metadata: { actorName: "Lin" } },
        ]),
      ]);

      // The org-scoped history pattern used by decision-platform/queries.ts:
      const fetchHistory = async (subjectType: string, recordIds: string[]) =>
        db
          .select({
            subjectId: auditEvents.subjectId,
            action: auditEvents.action,
            createdAt: auditEvents.createdAt,
            metadata: auditEvents.metadata,
          })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.organizationId, orgA),
              eq(auditEvents.subjectType, subjectType),
              inArray(auditEvents.subjectId, recordIds),
            ),
          )
          .orderBy(auditEvents.createdAt);
      const history = await fetchHistory("market_data_record", [recordId, foreignRecordId]);

      expect(history.map((entry) => entry.action)).toEqual([
        "market-data.submit",
        "market-data.reject",
        "market-data.resubmit",
        "market-data.approve",
      ]);
      expect(history.every((entry) => entry.subjectId === recordId)).toBe(true);
      // Actor names captured at event time survive the query.
      expect(history.map((entry) => (entry.metadata as { actorName?: string })?.actorName)).toEqual([
        "Ada",
        "Grace",
        "Ada",
        "Grace",
      ]);

      // The subject-type filter keeps other records' trails separate.
      const fleetHistory = await fetchHistory("fleet_asset", [fleetAssetId]);
      expect(fleetHistory.map((entry) => entry.action)).toEqual(["fleet.create"]);
      expect(fleetHistory[0].subjectId).toBe(fleetAssetId);
    } finally {
      await db.delete(organizations).where(eq(organizations.id, orgA));
      await db.delete(organizations).where(eq(organizations.id, orgB));
    }
  }, 30_000);
});

describe.skipIf(!url)("optimization study detail (integration)", () => {
  it("resolves a study with candidates, fenced by organization", async () => {
    const db = drizzle({ client: neon(url!) });

    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const scenarioA = crypto.randomUUID();
    const studyA = crypto.randomUUID();
    const studyB = crypto.randomUUID();

    const problem = {
      objective: "balanced",
      maximumCapexMinor: null,
      minimumRenewableFrac: null,
      maximumUnservedKwh: 0,
      pvCandidatesKwp: [0, 5],
      batteryCandidatesKwh: [0, 5],
      inverterCandidatesKw: [5],
      cost: { pvMinorPerKwp: 80_000, batteryMinorPerKwh: 60_000, inverterMinorPerKw: 40_000, fixedMinor: 100_000 },
    };

    try {
      await db.batch([
        db.insert(organizations).values([
          { id: orgA, name: "study-org-a" },
          { id: orgB, name: "study-org-b" },
        ]),
        db.insert(organizationMembers).values([
          { organizationId: orgA, authUserId: "study-user-a", role: "owner" },
          { organizationId: orgB, authUserId: "study-user-b", role: "owner" },
        ]),
        db.insert(sites).values([
          { id: siteA, organizationId: orgA, name: "Study HQ", countryCode: "KE", timezone: "Africa/Nairobi" },
        ]),
        db.insert(scenarios).values([
          { id: scenarioA, siteId: siteA, name: "Study baseline" },
        ]),
        db.insert(optimizationStudies).values([
          { id: studyA, organizationId: orgA, scenarioId: scenarioA, status: "succeeded", objective: "balanced", problem, candidates: [{ id: "c1", rank: 1, feasible: true, capexMinor: 100, pvKwp: 5, batteryKwh: 5, inverterKw: 5, lifecycleCostMinor: 900, renewableFrac: 0.8, unservedKwh: 0, emissionsKg: 20, bindingConstraints: [], explanation: "ok" }], requestedBy: "study-user-a" },
          { id: studyB, organizationId: orgB, scenarioId: scenarioA, status: "queued", objective: "balanced", problem, candidates: [], requestedBy: "study-user-b" },
        ]),
      ]);

      // The org-scoped detail pattern used by decision-platform/queries.ts:
      const readStudy = (organizationId: string, studyId: string) =>
        db
          .select({
            id: optimizationStudies.id,
            status: optimizationStudies.status,
            candidates: optimizationStudies.candidates,
            countryCode: sites.countryCode,
          })
          .from(optimizationStudies)
          .innerJoin(scenarios, eq(optimizationStudies.scenarioId, scenarios.id))
          .innerJoin(sites, eq(scenarios.siteId, sites.id))
          .where(and(eq(optimizationStudies.id, studyId), eq(sites.organizationId, organizationId)))
          .limit(1);

      const own = await readStudy(orgA, studyA);
      expect(own).toHaveLength(1);
      expect(own[0].status).toBe("succeeded");
      expect(own[0].countryCode).toBe("KE");
      expect((own[0].candidates as Array<{ rank: number }>)[0].rank).toBe(1);
      // The same study id from another org resolves to nothing.
      expect(await readStudy(orgB, studyA)).toHaveLength(0);
    } finally {
      await db.delete(organizations).where(eq(organizations.id, orgA));
      await db.delete(organizations).where(eq(organizations.id, orgB));
    }
  }, 30_000);
});
