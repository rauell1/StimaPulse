import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { calculationRuns, scenarios, sites } from "@/db/schema";
import type { PreviewResult } from "@/domain/schema";

export interface RunListItem {
  id: string;
  engineName: string;
  engineVersion: string;
  authority: string;
  status: string;
  failureMessage: string | null;
  createdAt: Date;
  completedAt: Date | null;
  outputs: PreviewResult | null;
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
      createdAt: calculationRuns.createdAt,
      completedAt: calculationRuns.completedAt,
      outputs: calculationRuns.outputs,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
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
