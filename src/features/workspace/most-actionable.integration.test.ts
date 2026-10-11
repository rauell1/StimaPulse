import { e2eMigrationUrl } from "../../../scripts/e2e-database";
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { mostActionableScenario } from "./scenario-queries";

/**
 * Org-level "most actionable scenario" ranking, exercised against a real
 * Postgres database.
 *
 * Runs only when TEST_DATABASE_URL points at a disposable Neon branch -
 * never at production. Skipped otherwise so CI without database secrets
 * stays green (same contract as src/db/isolation.integration.test.ts).
 *
 * Asserts the ranking contract: unfinished work beats ready
 * recommendations (regardless of recency), ready scenarios break ties by
 * latest activity (the run time, not the scenario's creation time), an
 * in-flight authoritative calculation ranks above everything, and archived
 * scenarios are never picked.
 */

const url = process.env.TEST_DATABASE_URL
  ? e2eMigrationUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)
  : undefined;

describe.skipIf(!url)("mostActionableScenario (integration)", () => {
  const db = () => drizzle({ client: neon(url!), schema });

  const T = (day: number) => `2026-06-0${day}T12:00:00.000Z`;

  async function seedScenario(
    client: ReturnType<typeof db>,
    options: {
      scenarioId: string;
      siteId: string;
      name: string;
      createdAt: string;
      status?: string;
      run?: { createdAt: string; status: string; authority: string; outputs?: unknown };
    },
  ) {
    const assumptionSetId = crypto.randomUUID();
    const runId = options.run ? crypto.randomUUID() : undefined;
    await client.batch([
      client.insert(schema.scenarios).values({
        id: options.scenarioId,
        siteId: options.siteId,
        name: options.name,
        status: (options.status ?? "draft") as schema.ScenarioStatus,
        createdAt: new Date(options.createdAt),
      }),
      client.insert(schema.assumptionSets).values({
        id: assumptionSetId,
        scenarioId: options.scenarioId,
        version: 1,
        schemaVersion: "test",
        data: {},
        createdBy: "integration-test",
      }),
      ...(runId
        ? [
            client.insert(schema.calculationRuns).values({
              id: runId,
              scenarioId: options.scenarioId,
              assumptionSetId,
              engineName: "test-engine",
              engineVersion: "1.0",
              schemaVersion: "test",
              authority: options.run!.authority as schema.RunAuthority,
              status: options.run!.status as schema.RunStatus,
              inputs: {},
              outputs: options.run!.outputs ?? null,
              requestedBy: "integration-test",
              createdAt: new Date(options.run!.createdAt),
            }),
          ]
        : []),
    ]);
  }

  it("prefers unfinished work over a ready recommendation, and never an archived one", async () => {
    const client = db();
    const org = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const siteB = crypto.randomUUID();
    const siteC = crypto.randomUUID();
    const unfinished = crypto.randomUUID();
    const ready = crypto.randomUUID();
    const archived = crypto.randomUUID();

    try {
      await client.batch([
        client.insert(schema.organizations).values({ id: org, name: "ma-org-1" }),
        client.insert(schema.sites).values([
          { id: siteA, organizationId: org, name: "A", countryCode: "KE", timezone: "Africa/Nairobi" },
          { id: siteB, organizationId: org, name: "B", countryCode: "KE", timezone: "Africa/Nairobi" },
          { id: siteC, organizationId: org, name: "C", countryCode: "KE", timezone: "Africa/Nairobi" },
        ]),
      ]);
      // Oldest: unfinished assessment (no runs at all).
      await seedScenario(client, { scenarioId: unfinished, siteId: siteA, name: "unfinished", createdAt: T(1) });
      // Newer: a ready recommendation.
      await seedScenario(client, {
        scenarioId: ready,
        siteId: siteB,
        name: "ready",
        createdAt: T(2),
        run: { createdAt: T(2), status: "succeeded", authority: "preview", outputs: { ok: true } },
      });
      // Newest of all: archived with an in-flight authoritative run - the highest
      // possible rank - yet it must never be picked.
      await seedScenario(client, {
        scenarioId: archived,
        siteId: siteC,
        name: "archived",
        createdAt: T(3),
        status: "archived",
        run: { createdAt: T(3), status: "queued", authority: "authoritative" },
      });

      const pick = await mostActionableScenario(org, client);
      expect(pick?.id).toBe(unfinished);
      expect(pick?.name).toBe("unfinished");
    } finally {
      await client.delete(schema.organizations).where(eq(schema.organizations.id, org));
    }
  });

  it("breaks ready-recommendation ties by latest activity, not scenario creation", async () => {
    const client = db();
    const org = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const siteB = crypto.randomUUID();
    const ranRecently = crypto.randomUUID();
    const createdLater = crypto.randomUUID();

    try {
      await client.batch([
        client.insert(schema.organizations).values({ id: org, name: "ma-org-2" }),
        client.insert(schema.sites).values([
          { id: siteA, organizationId: org, name: "A", countryCode: "NG", timezone: "Africa/Lagos" },
          { id: siteB, organizationId: org, name: "B", countryCode: "NG", timezone: "Africa/Lagos" },
        ]),
      ]);
      // Scenario A was created first but its run is the most recent activity.
      await seedScenario(client, {
        scenarioId: ranRecently,
        siteId: siteA,
        name: "ran-recently",
        createdAt: T(1),
        run: { createdAt: T(3), status: "succeeded", authority: "preview", outputs: { ok: true } },
      });
      // Scenario B was created later but its last run is older.
      await seedScenario(client, {
        scenarioId: createdLater,
        siteId: siteB,
        name: "created-later",
        createdAt: T(2),
        run: { createdAt: T(1), status: "succeeded", authority: "preview", outputs: { ok: true } },
      });

      const pick = await mostActionableScenario(org, client);
      expect(pick?.id).toBe(ranRecently);
    } finally {
      await client.delete(schema.organizations).where(eq(schema.organizations.id, org));
    }
  });

  it("ranks an in-flight authoritative calculation above unfinished work", async () => {
    const client = db();
    const org = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const siteB = crypto.randomUUID();
    const inFlight = crypto.randomUUID();
    const unfinished = crypto.randomUUID();

    try {
      await client.batch([
        client.insert(schema.organizations).values({ id: org, name: "ma-org-3" }),
        client.insert(schema.sites).values([
          { id: siteA, organizationId: org, name: "A", countryCode: "ZA", timezone: "Africa/Johannesburg" },
          { id: siteB, organizationId: org, name: "B", countryCode: "ZA", timezone: "Africa/Johannesburg" },
        ]),
      ]);
      // Older: calculation is queued/running - the user is waiting on it.
      await seedScenario(client, {
        scenarioId: inFlight,
        siteId: siteA,
        name: "calculating",
        createdAt: T(1),
        run: { createdAt: T(1), status: "queued", authority: "authoritative" },
      });
      // Newer: plain unfinished work.
      await seedScenario(client, {
        scenarioId: unfinished,
        siteId: siteB,
        name: "unfinished-newer",
        createdAt: T(2),
      });

      const pick = await mostActionableScenario(org, client);
      expect(pick?.id).toBe(inFlight);
    } finally {
      await client.delete(schema.organizations).where(eq(schema.organizations.id, org));
    }
  });

  it("returns null when every scenario is archived", async () => {
    const client = db();
    const org = crypto.randomUUID();
    const siteA = crypto.randomUUID();
    const archived = crypto.randomUUID();

    try {
      await client.batch([
        client.insert(schema.organizations).values({ id: org, name: "ma-org-4" }),
        client.insert(schema.sites).values([
          { id: siteA, organizationId: org, name: "A", countryCode: "GH", timezone: "Africa/Accra" },
        ]),
      ]);
      await seedScenario(client, {
        scenarioId: archived,
        siteId: siteA,
        name: "archived",
        createdAt: T(1),
        status: "archived",
        run: { createdAt: T(1), status: "succeeded", authority: "preview", outputs: { ok: true } },
      });

      expect(await mostActionableScenario(org, client)).toBeNull();
    } finally {
      await client.delete(schema.organizations).where(eq(schema.organizations.id, org));
    }
  });
});
