import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  organizations,
  organizationMembers,
  sites,
  scenarios,
} from "./schema";

/**
 * Two-organization tenant-isolation test (Phase 4 exit criterion).
 *
 * Runs only when TEST_DATABASE_URL points at a disposable Neon branch —
 * never at production. Skipped otherwise so CI without database secrets
 * stays green. It exercises the exact join+filter pattern the scenario
 * queries use and proves a foreign-org scenario id resolves to nothing.
 */

const url = process.env.TEST_DATABASE_URL;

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
