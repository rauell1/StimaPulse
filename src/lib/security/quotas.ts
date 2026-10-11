import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { organizations, usageCounters } from "@/db/schema";
import { effectivePlan, PLANS } from "@/lib/billing/plans";

/**
 * Per-organization quotas, counted from the shared database - correct
 * across serverless instances (unlike process-memory limits; ADR-0002).
 */

import { utcDayStart } from "./quota-window";
export { utcDayStart };

export interface QuotaDecision {
  allowed: boolean;
  used: number;
  limit: number;
}

export async function checkAuthoritativeRunQuota(
  organizationId: string,
): Promise<QuotaDecision> {
  const rows = await db()
    .select({ used: usageCounters.used, planTier: organizations.planTier, planExpiresAt: organizations.planExpiresAt })
    .from(organizations)
    .leftJoin(usageCounters, and(eq(usageCounters.organizationId, organizations.id), eq(usageCounters.resource, "authoritative-run"), eq(usageCounters.window, utcDayStart().toISOString().slice(0,10))))
    .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)));
  const row = rows[0];
  if (!row) return { allowed: false, used: 0, limit: 0 };
  const limit = PLANS[effectivePlan(row)].calculationsPerDay;
  const used = row.used ?? 0;
  return { allowed: used < limit, used, limit };
}
