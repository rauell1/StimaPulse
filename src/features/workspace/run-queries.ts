import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  calculationRuns,
  scenarios,
  sites,
  organizations,
  assumptionSets,
  generatedReports,
} from "@/db/schema";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";

export interface RunListItem {
  id: string;
  engineName: string;
  engineVersion: string;
  authority: string;
  status: string;
  failureMessage: string | null;
  /** The design version the run calculated; compare with the scenario's active one. */
  assumptionSetId: string;
  createdAt: Date;
  completedAt: Date | null;
  outputs: PreviewResult | null;
  artifactReportId: string | null;
  artifactStatus: string | null;
}

const RUN_HISTORY_LIMIT = 20;

/** Run history for a scenario, org-fenced through the site join. */
export async function listRuns(
  organizationId: string,
  scenarioId: string,
): Promise<RunListItem[]> {
  const rows = await db()
    .select({
      id: calculationRuns.id,
      engineName: calculationRuns.engineName,
      engineVersion: calculationRuns.engineVersion,
      authority: calculationRuns.authority,
      status: calculationRuns.status,
      failureMessage: calculationRuns.failureMessage,
      assumptionSetId: calculationRuns.assumptionSetId,
      createdAt: calculationRuns.createdAt,
      completedAt: calculationRuns.completedAt,
      outputs: calculationRuns.outputs,
      artifactReportId: generatedReports.id,
      artifactStatus: generatedReports.status,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .leftJoin(
      generatedReports,
      and(
        eq(generatedReports.calculationRunId, calculationRuns.id),
        eq(generatedReports.format, "json"),
      ),
    )
    .where(
      and(
        eq(calculationRuns.scenarioId, scenarioId),
        eq(sites.organizationId, organizationId),
      ),
    )
    .orderBy(desc(calculationRuns.createdAt))
    .limit(RUN_HISTORY_LIMIT);
  return rows.map((r) => ({ ...r, outputs: r.outputs as PreviewResult | null }));
}

export interface RunRecord {
  id: string;
  scenarioId: string;
  scenarioName: string;
  siteName: string;
  countryCode: string;
  timezone: string;
  organizationName: string;
  assumptionVersion: number;
  regionalDataVersions: Record<string, string>;
  engineName: string;
  engineVersion: string;
  schemaVersion: string;
  authority: string;
  status: string;
  inputs: PreviewInputs;
  outputs: PreviewResult | null;
  requestedBy: string;
  createdAt: Date;
  completedAt: Date | null;
  aiAnalysis: string | null;
}

/** Full run record for reports/exports, org-fenced. Null = not yours/absent. */
export async function getRunRecord(
  organizationId: string,
  runId: string,
): Promise<RunRecord | null> {
  const rows = await db()
    .select({
      id: calculationRuns.id,
      scenarioId: calculationRuns.scenarioId,
      scenarioName: scenarios.name,
      siteName: sites.name,
      countryCode: sites.countryCode,
      timezone: sites.timezone,
      organizationName: organizations.name,
      assumptionVersion: assumptionSets.version,
      regionalDataVersions: assumptionSets.regionalDataVersions,
      engineName: calculationRuns.engineName,
      engineVersion: calculationRuns.engineVersion,
      schemaVersion: calculationRuns.schemaVersion,
      authority: calculationRuns.authority,
      status: calculationRuns.status,
      inputs: calculationRuns.inputs,
      outputs: calculationRuns.outputs,
      requestedBy: calculationRuns.requestedBy,
      createdAt: calculationRuns.createdAt,
      completedAt: calculationRuns.completedAt,
      aiAnalysis: calculationRuns.aiAnalysis,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .innerJoin(organizations, eq(sites.organizationId, organizations.id))
    .innerJoin(
      assumptionSets,
      eq(calculationRuns.assumptionSetId, assumptionSets.id),
    )
    .where(
      and(
        eq(calculationRuns.id, runId),
        eq(sites.organizationId, organizationId),
        isNull(organizations.deletedAt),
        isNull(sites.deletedAt),
        isNull(scenarios.deletedAt),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    regionalDataVersions: row.regionalDataVersions as Record<string, string>,
    inputs: row.inputs as PreviewInputs,
    outputs: row.outputs as PreviewResult | null,
  };
}
