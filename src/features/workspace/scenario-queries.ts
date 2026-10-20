import "server-only";
import { and, desc, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { db, type Database } from "@/db";
import {
  sites,
  scenarios,
  assumptionSets,
  calculationRuns,
  customers,
} from "@/db/schema";
import type { PreviewResult } from "@/domain/schema";
import { normalizePlanDraft, type PlanDraft } from "./plan-draft";
import {
  decodeCursor,
  encodeCursor,
  DEFAULT_PAGE_SIZE,
} from "./pagination";
import { compareActionability, nextStepFor } from "./next-step";
import { customersReady } from "@/features/customers/availability";

/**
 * Scenario reads. EVERY function takes the verified organizationId from the
 * caller's membership and filters through the site join - a scenario id
 * from another tenant simply does not exist here (queries return null/[],
 * pages respond 404).
 */

export interface ScenarioListItem {
  id: string;
  name: string;
  status: string;
  siteId: string;
  siteName: string;
  countryCode: string;
  gridEnabled: boolean;
  solarEnabled: boolean;
  evChargingEnabled: boolean;
  waterPumpingEnabled: boolean;
  /** Latest succeeded run, when one exists - lets list consumers decide the scenario's next action. */
  latestRun: { id: string; hasOutputs: boolean } | null;
  createdAt: Date;
}

export interface ScenarioPage {
  items: ScenarioListItem[];
  nextCursor: string | null;
}

export async function listScenarios(
  organizationId: string,
  rawCursor?: string | null,
  pageSize = DEFAULT_PAGE_SIZE,
): Promise<ScenarioPage> {
  const cursor = decodeCursor(rawCursor);
  const cursorFilter = cursor
    ? or(
        lt(scenarios.createdAt, new Date(cursor.createdAt)),
        and(
          eq(scenarios.createdAt, new Date(cursor.createdAt)),
          lt(scenarios.id, cursor.id),
        ),
      )
    : undefined;

  const rows = await db()
    .select({
      id: scenarios.id,
      name: scenarios.name,
      status: scenarios.status,
      siteId: sites.id,
      siteName: sites.name,
      countryCode: sites.countryCode,
      gridEnabled: sites.gridEnabled,
      solarEnabled: sites.solarEnabled,
      evChargingEnabled: sites.evChargingEnabled,
      waterPumpingEnabled: sites.waterPumpingEnabled,
      createdAt: scenarios.createdAt,
    })
    .from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(sites.organizationId, organizationId),
        isNull(scenarios.deletedAt),
        isNull(sites.deletedAt),
        cursorFilter,
      ),
    )
    .orderBy(desc(scenarios.createdAt), desc(scenarios.id))
    .limit(pageSize + 1);

  const page = rows.slice(0, pageSize);
  const runs = await latestRunFor(page);

  return {
    items: page.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      siteId: r.siteId,
      siteName: r.siteName,
      countryCode: r.countryCode,
      gridEnabled: r.gridEnabled,
      solarEnabled: r.solarEnabled,
      evChargingEnabled: r.evChargingEnabled,
      waterPumpingEnabled: r.waterPumpingEnabled,
      latestRun: runs.get(r.id) ?? null,
      createdAt: r.createdAt,
    })),
    nextCursor:
      rows.length > pageSize
        ? encodeCursor({
            createdAt: page[page.length - 1].createdAt.toISOString(),
            id: page[page.length - 1].id,
          })
        : null,
  };
}

/**
 * Scenarios with a queued or running authoritative run: the user is
 * waiting on a real calculation, so the scenario's next step is "in
 * progress" rather than resume or review. Preview runs are synchronous and
 * illustrative runs are lab-side, so only authoritative runs count.
 */
async function inFlightRunFor(
  page: { id: string }[],
  client: Database = db(),
): Promise<Set<string>> {
  if (page.length === 0) return new Set();
  const rows = await client
    .select({ scenarioId: calculationRuns.scenarioId })
    .from(calculationRuns)
    .where(
      and(
        inArray(
          calculationRuns.scenarioId,
          page.map((r) => r.id),
        ),
        inArray(calculationRuns.status, ["queued", "running"]),
        eq(calculationRuns.authority, "authoritative"),
      ),
    );
  return new Set(rows.map((r) => r.scenarioId));
}

/**
 * The few most recently created options for the Home "Your projects" list,
 * each with its in-flight status so the list shows the same next step as
 * the rest of the workspace. Reuses listScenarios (organization-scoped) and
 * looks up in-flight runs only for the returned option ids.
 */
export async function listRecentScenarios(
  organizationId: string,
  limit = 5,
): Promise<(ScenarioListItem & { hasInFlightRun: boolean })[]> {
  const page = await listScenarios(organizationId, null, limit);
  const inFlight = await inFlightRunFor(page.items);
  return page.items.map((item) => ({
    ...item,
    hasInFlightRun: inFlight.has(item.id),
  }));
}

/**
 * The single newest scenario per site (with its latest succeeded run and
 * in-flight status), used by the projects card grid to drive each card's
 * next-step CTA. Independent of scenario pagination, so "continue" always
 * points at the true latest saved assessment for the site, no matter which
 * page is being viewed.
 */
export interface LatestScenarioPerSite {
  id: string;
  latestRun: { id: string; hasOutputs: boolean } | null;
  hasInFlightRun: boolean;
}

export async function latestScenarioPerSite(
  organizationId: string,
): Promise<Map<string, LatestScenarioPerSite>> {
  const rows = await db()
    .selectDistinctOn([sites.id], {
      siteId: sites.id,
      id: scenarios.id,
    })
    .from(sites)
    .innerJoin(scenarios, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(sites.organizationId, organizationId),
        isNull(sites.deletedAt),
        isNull(scenarios.deletedAt),
      ),
    )
    .orderBy(sites.id, desc(scenarios.createdAt), desc(scenarios.id));

  const [runs, inFlight] = await Promise.all([
    latestRunFor(rows),
    inFlightRunFor(rows),
  ]);
  return new Map(
    rows.map((r) => [
      r.siteId,
      {
        id: r.id,
        latestRun: runs.get(r.id) ?? null,
        hasInFlightRun: inFlight.has(r.id),
      },
    ]),
  );
}

/**
 * Latest succeeded run per scenario (id, whether it produced outputs, and
 * when it ran), so list consumers can decide a scenario's next action and
 * recency without per-row queries. Runs are immutable once terminal, so
 * this never changes under a reader.
 */
async function latestRunFor(
  page: { id: string }[],
  client: Database = db(),
): Promise<Map<string, { id: string; hasOutputs: boolean; createdAt: Date }>> {
  if (page.length === 0) return new Map();
  const rows = await client
    .selectDistinctOn([calculationRuns.scenarioId], {
      scenarioId: calculationRuns.scenarioId,
      id: calculationRuns.id,
      outputs: calculationRuns.outputs,
      createdAt: calculationRuns.createdAt,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .where(
      and(
        inArray(
          calculationRuns.scenarioId,
          page.map((r) => r.id),
        ),
        eq(calculationRuns.status, "succeeded"),
        eq(calculationRuns.authority, "authoritative"),
        eq(calculationRuns.assumptionSetId, scenarios.activeAssumptionSetId),
      ),
    )
    .orderBy(calculationRuns.scenarioId, desc(calculationRuns.createdAt));
  return new Map(
    rows.map((r) => [
      r.scenarioId,
      {
        id: r.id,
        hasOutputs: Boolean(r.outputs),
        createdAt: r.createdAt,
      },
    ]),
  );
}

export interface MostActionableScenario {
  id: string;
  name: string;
  siteId: string;
  siteName: string;
  latestRun: { id: string; hasOutputs: boolean; createdAt: Date } | null;
  hasInFlightRun: boolean;
  createdAt: Date;
}

/**
 * The single most actionable scenario across the organization, for the
 * workspace Home "Next step" hero. An in-flight authoritative calculation
 * ranks first, then unfinished assessments, then ready recommendations;
 * within the same tier the most recently active scenario wins (activity =
 * scenario creation or its latest run). Archived scenarios are never
 * candidates.
 */
export async function mostActionableScenario(
  organizationId: string,
  client: Database = db(),
): Promise<MostActionableScenario | null> {
  const rows = await client
    .select({
      id: scenarios.id,
      name: scenarios.name,
      siteId: sites.id,
      siteName: sites.name,
      createdAt: scenarios.createdAt,
    })
    .from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(sites.organizationId, organizationId),
        isNull(sites.deletedAt),
        isNull(scenarios.deletedAt),
        ne(scenarios.status, "archived"),
      ),
    );

  const [runs, inFlight] = await Promise.all([
    latestRunFor(rows, client),
    inFlightRunFor(rows, client),
  ]);
  const candidates = rows.map((row) => {
    const latestRun = runs.get(row.id) ?? null;
    const hasInFlightRun = inFlight.has(row.id);
    return {
      scenario: {
        id: row.id,
        name: row.name,
        siteId: row.siteId,
        siteName: row.siteName,
        latestRun,
        hasInFlightRun,
        createdAt: row.createdAt,
      },
      step: nextStepFor({ id: row.id, latestRun, hasInFlightRun }),
      lastActiveAt: Math.max(
        row.createdAt.getTime(),
        latestRun ? latestRun.createdAt.getTime() : 0,
      ),
    };
  });
  candidates.sort(compareActionability);
  return candidates[0]?.scenario ?? null;
}

export interface ScenarioDetail {
  id: string;
  name: string;
  status: string;
  siteId: string;
  siteName: string;
  /** The customer the project belongs to, when it has one. */
  customer: { id: string; name: string } | null;
  organizationId: string;
  assumptionSetId: string | null;
  assumptionVersion: number | null;
  draft: PlanDraft | null;
  latestRun: {
    id: string;
    engineName: string;
    engineVersion: string;
    authority: string;
    status: string;
    createdAt: Date;
    outputs: PreviewResult | null;
  } | null;
}

/** Returns null when the scenario doesn't exist IN THIS ORGANIZATION. */
export async function getScenario(
  organizationId: string,
  scenarioId: string,
): Promise<ScenarioDetail | null> {
  const columns = {
    id: scenarios.id,
    name: scenarios.name,
    status: scenarios.status,
    siteId: sites.id,
    siteName: sites.name,
    organizationId: sites.organizationId,
    activeAssumptionSetId: scenarios.activeAssumptionSetId,
  };
  const match = and(
    eq(scenarios.id, scenarioId),
    eq(sites.organizationId, organizationId),
    isNull(scenarios.deletedAt),
  );
  // Before the customers migration the project simply has no customer.
  const rows = (await customersReady())
    ? await db()
        .select({ ...columns, customerId: customers.id, customerName: customers.name })
        .from(scenarios)
        .innerJoin(sites, eq(scenarios.siteId, sites.id))
        .leftJoin(customers, and(
          eq(customers.id, sites.customerId),
          eq(customers.organizationId, organizationId),
          isNull(customers.deletedAt),
        ))
        .where(match)
        .limit(1)
    : (await db()
        .select(columns)
        .from(scenarios)
        .innerJoin(sites, eq(scenarios.siteId, sites.id))
        .where(match)
        .limit(1)).map((row) => ({ ...row, customerId: null, customerName: null }));
  const scenario = rows[0];
  if (!scenario) return null;

  const [sets, runs] = await Promise.all([
    scenario.activeAssumptionSetId
      ? db()
          .select({
            version: assumptionSets.version,
            data: assumptionSets.data,
          })
          .from(assumptionSets)
          .where(eq(assumptionSets.id, scenario.activeAssumptionSetId))
          .limit(1)
      : Promise.resolve([]),
    db()
      .select({
        id: calculationRuns.id,
        engineName: calculationRuns.engineName,
        engineVersion: calculationRuns.engineVersion,
        authority: calculationRuns.authority,
        status: calculationRuns.status,
        createdAt: calculationRuns.createdAt,
        outputs: calculationRuns.outputs,
      })
      .from(calculationRuns)
      .where(
        and(
          eq(calculationRuns.scenarioId, scenarioId),
          eq(calculationRuns.status, "succeeded"),
          eq(calculationRuns.authority, "authoritative"),
          eq(calculationRuns.assumptionSetId, scenario.activeAssumptionSetId ?? "00000000-0000-0000-0000-000000000000"),
        ),
      )
      .orderBy(desc(calculationRuns.createdAt))
      .limit(1),
  ]);

  let assumptionVersion: number | null = null;
  let draft: PlanDraft | null = null;
  if (sets[0]) {
    assumptionVersion = sets[0].version;
    const data = sets[0].data as { draft?: unknown };
    draft = normalizePlanDraft(data.draft);
  }

  return {
    id: scenario.id,
    name: scenario.name,
    status: scenario.status,
    siteId: scenario.siteId,
    siteName: scenario.siteName,
    customer: scenario.customerId && scenario.customerName
      ? { id: scenario.customerId, name: scenario.customerName }
      : null,
    organizationId: scenario.organizationId,
    assumptionSetId: scenario.activeAssumptionSetId,
    assumptionVersion,
    draft,
    latestRun: runs[0]
      ? { ...runs[0], outputs: runs[0].outputs as PreviewResult | null }
      : null,
  };
}
