import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { calculationRuns, scenarios, sites } from "@/db/schema";

/**
 * Per-organization quotas, counted from the shared database — correct
 * across serverless instances (unlike process-memory limits; ADR-0002).
 */

export const AUTHORITATIVE_RUNS_PER_DAY = 50;

import { utcDayStart } from "./quota-window";
export { utcDayStart };

export interface QuotaDecision {
  allowed: boolean;
  used: number;
  limit: number;
}

export async function checkAuthoritativeRunQuota(
  organizationId: string,
  limit: number = AUTHORITATIVE_RUNS_PER_DAY,
): Promise<QuotaDecision> {
  const rows = await db()
    .select({ n: count() })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(
      and(
        eq(sites.organizationId, organizationId),
        eq(calculationRuns.authority, "authoritative"),
        gte(calculationRuns.createdAt, utcDayStart()),
      ),
    );
  const used = rows[0]?.n ?? 0;
  return { allowed: used < limit, used, limit };
}
