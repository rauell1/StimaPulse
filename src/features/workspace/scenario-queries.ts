import "server-only";
import { and, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import {
  sites,
  scenarios,
  assumptionSets,
  calculationRuns,
} from "@/db/schema";
import type { PreviewResult } from "@/domain/schema";
import { normalizePlanDraft, type PlanDraft } from "./plan-draft";
import {
  decodeCursor,
  encodeCursor,
  DEFAULT_PAGE_SIZE,
} from "./pagination";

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
  assumptionVersion: number | null;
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
      activeAssumptionSetId: scenarios.activeAssumptionSetId,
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
  const versions = await versionsFor(page.map((r) => r.activeAssumptionSetId));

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
      assumptionVersion: versions.get(r.activeAssumptionSetId ?? "") ?? null,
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

async function versionsFor(
  ids: (string | null)[],
): Promise<Map<string, number>> {
  const present = ids.filter((x): x is string => x !== null);
  if (present.length === 0) return new Map();
  const rows = await db()
    .select({ id: assumptionSets.id, version: assumptionSets.version })
    .from(assumptionSets)
    .where(inArray(assumptionSets.id, present));
  return new Map(rows.map((r) => [r.id, r.version]));
}

export interface ScenarioDetail {
  id: string;
  name: string;
  status: string;
  siteId: string;
  siteName: string;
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
  const rows = await db()
    .select({
      id: scenarios.id,
      name: scenarios.name,
      status: scenarios.status,
      siteId: sites.id,
      siteName: sites.name,
      organizationId: sites.organizationId,
      activeAssumptionSetId: scenarios.activeAssumptionSetId,
    })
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
    organizationId: scenario.organizationId,
    assumptionSetId: scenario.activeAssumptionSetId,
    assumptionVersion,
    draft,
    latestRun: runs[0]
      ? { ...runs[0], outputs: runs[0].outputs as PreviewResult | null }
      : null,
  };
}
