import { hasPermanentEnterpriseAccess } from "@/lib/billing/admin-entitlement";
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import {
  organizations,
  organizationMembers,
  sites,
  scenarios,
  calculationRuns,
  customers,
  type OrganizationRole,
} from "@/db/schema";
import { logger } from "@/lib/observability/logger";
import type { PreviewResult } from "@/domain/schema";
import { selectWorkspaceOrganization } from "./workspace-context";
import { customersReady } from "@/features/customers/availability";

/**
 * Read-side helpers for the workspace. Every query is scoped to the
 * caller's verified membership; page components never touch the db client
 * directly. `cache()` dedupes the context lookup within one request.
 */

export interface WorkspaceContext {
  authUserId: string;
  displayName: string;
  /** Signed-in user details for the workspace chrome, so the layout needs no second session lookup. */
  user?: { email: string | null; emailVerified: boolean; name: string | null };
  organization: { id: string; name: string; role: OrganizationRole; planTier: string; planExpiresAt: Date | null; permanentEnterpriseAccess?: boolean } | null;
  organizations: { id: string; name: string; role: OrganizationRole; planTier: string; planExpiresAt: Date | null; permanentEnterpriseAccess?: boolean }[];
  /** True when the database was unreachable - UI must show a degraded state. */
  degraded: boolean;
}

export const getWorkspaceContext = cache(
  async (): Promise<WorkspaceContext | null> => {
    let session = null;
    const requestCookies = await cookies();
    try {
      const rawCookieString = requestCookies
        .getAll()
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      const result = await auth.getSession({
        fetchOptions: {
          headers: {
            cookie: rawCookieString,
          },
        },
      });
      session = result?.data ?? null;
    } catch (err) {
      logger.error("workspace: getSession error", {
        reason: err instanceof Error ? err.message : "unknown",
      });
    }

    const user = session?.user;
    logger.info("workspace-context-lookup", {
      hasUser: Boolean(user),
      userId: user?.id,
    });
    if (!user) return null;

    const base = {
      authUserId: user.id,
      displayName: user.name?.split(" ")[0] || "there",
      user: { email: user.email ?? null, emailVerified: user.emailVerified === true, name: user.name ?? null },
    };
    try {
      const rows = await db()
        .select({
          id: organizations.id,
          name: organizations.name,
          role: organizationMembers.role,
          planTier: organizations.planTier,
          planExpiresAt: organizations.planExpiresAt,
        })
        .from(organizationMembers)
        .innerJoin(
          organizations,
          eq(organizationMembers.organizationId, organizations.id),
        )
        .where(
          and(
            eq(organizationMembers.authUserId, user.id),
            isNull(organizations.deletedAt),
          ),
        )
        .orderBy(organizations.createdAt);
      const entitledRows = rows.map(row => ({ ...row, permanentEnterpriseAccess: hasPermanentEnterpriseAccess(user) }));
      const selectedOrganizationId = (
        requestCookies.get("StimaPulse-org-v2") ?? requestCookies.get("StimaPulse-org")
      )?.value;
      const organization = selectWorkspaceOrganization(
        entitledRows,
        selectedOrganizationId,
      );
      return { ...base, organization, organizations: entitledRows, degraded: false };
    } catch (error) {
      logger.error("workspace: context query failed", {
        reason: error instanceof Error ? error.stack || error.message : String(error),
        details: error,
      });
      return { ...base, organization: null, organizations: [], degraded: true };
    }
  },
);

export async function findOrganizationByDomain(domain: string) {
  if (!domain) return null;
  const rows = await db()
    .select({
      id: organizations.id,
      name: organizations.name,
    })
    .from(organizations)
    .where(
      and(
        eq(organizations.emailDomain, domain),
        isNull(organizations.deletedAt)
      )
    )
    .limit(1);
  return rows[0] ?? null;
}

export interface SiteListItem {
  id: string;
  name: string;
  customerId: string | null;
  customerName: string | null;
  countryCode: string;
  timezone: string;
  gridEnabled: boolean;
  solarEnabled: boolean;
  evChargingEnabled: boolean;
  waterPumpingEnabled: boolean;
  scenarioCount: number;
  createdAt: Date;
}

const SITE_LIST_LIMIT = 50;

/** Projects (sites) of an organization, newest first; optionally only one customer's. */
export async function listSites(
  organizationId: string,
  filter: { customerId?: string } = {},
): Promise<SiteListItem[]> {
  const columns = {
    id: sites.id,
    name: sites.name,
    countryCode: sites.countryCode,
    timezone: sites.timezone,
    gridEnabled: sites.gridEnabled,
    solarEnabled: sites.solarEnabled,
    evChargingEnabled: sites.evChargingEnabled,
    waterPumpingEnabled: sites.waterPumpingEnabled,
    createdAt: sites.createdAt,
    scenarioCount: count(scenarios.id),
  };
  const active = and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt));

  if (!(await customersReady())) {
    // Before the customers migration: same list, nobody's customer.
    if (filter.customerId) return [];
    const rows = await db()
      .select(columns)
      .from(sites)
      .leftJoin(scenarios, and(eq(scenarios.siteId, sites.id), isNull(scenarios.deletedAt)))
      .where(active)
      .groupBy(sites.id)
      .orderBy(desc(sites.createdAt))
      .limit(SITE_LIST_LIMIT);
    return rows.map((row) => ({ ...row, customerId: null, customerName: null }));
  }

  return db()
    .select({ ...columns, customerId: customers.id, customerName: customers.name })
    .from(sites)
    .leftJoin(scenarios, and(eq(scenarios.siteId, sites.id), isNull(scenarios.deletedAt)))
    .leftJoin(
      customers,
      and(
        eq(customers.id, sites.customerId),
        eq(customers.organizationId, organizationId),
        isNull(customers.deletedAt),
      ),
    )
    .where(and(active, filter.customerId ? eq(sites.customerId, filter.customerId) : undefined))
    .groupBy(sites.id, customers.id)
    .orderBy(desc(sites.createdAt))
    .limit(SITE_LIST_LIMIT);
}

export interface OverviewStats {
  siteCount: number;
  scenarioCount: number;
  runCount: number;
}

export async function getOverviewStats(
  organizationId: string,
): Promise<OverviewStats> {
  const [siteRows, scenarioRows, runRows] = await Promise.all([
    db()
      .select({ n: count() })
      .from(sites)
      .where(
        and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt)),
      ),
    db()
      .select({ n: count() })
      .from(scenarios)
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(
        and(
          eq(sites.organizationId, organizationId),
          isNull(scenarios.deletedAt),
        ),
      ),
    db()
      .select({ n: count() })
      .from(calculationRuns)
      .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
      .innerJoin(sites, eq(scenarios.siteId, sites.id))
      .where(eq(sites.organizationId, organizationId)),
  ]);
  return {
    siteCount: siteRows[0]?.n ?? 0,
    scenarioCount: scenarioRows[0]?.n ?? 0,
    runCount: runRows[0]?.n ?? 0,
  };
}

export interface OrgSystems {
  hasSolar: boolean;
  hasGrid: boolean;
  hasEV: boolean;
  hasWater: boolean;
  hasEnergy: boolean; // any of solar/grid/ev
  siteCount: number;
}

/** Which systems are enabled across any active site in the org - used to gate nav items. */
export async function getOrgSystems(organizationId: string): Promise<OrgSystems> {
  const rows = await db()
    .select({
      solarEnabled: sites.solarEnabled,
      gridEnabled: sites.gridEnabled,
      evChargingEnabled: sites.evChargingEnabled,
      waterPumpingEnabled: sites.waterPumpingEnabled,
    })
    .from(sites)
    .where(and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt)));

  const hasSolar = rows.some((r) => r.solarEnabled);
  const hasGrid = rows.some((r) => r.gridEnabled);
  const hasEV = rows.some((r) => r.evChargingEnabled);
  const hasWater = rows.some((r) => r.waterPumpingEnabled);
  return {
    hasSolar,
    hasGrid,
    hasEV,
    hasWater,
    hasEnergy: hasSolar || hasGrid || hasEV,
    siteCount: rows.length,
  };
}

export interface PortfolioRun {
  scenarioId: string;
  scenarioName: string;
  siteName: string;
  countryCode: string;
  runId: string;
  authority: string;
  createdAt: Date;
  outputs: PreviewResult;
}

/** Latest successful persisted run per scenario for an organization portfolio. */
export async function listPortfolioRuns(
  organizationId: string,
): Promise<PortfolioRun[]> {
  const rows = await db()
    .selectDistinctOn([scenarios.id], {
      scenarioId: scenarios.id,
      scenarioName: scenarios.name,
      siteName: sites.name,
      countryCode: sites.countryCode,
      runId: calculationRuns.id,
      authority: calculationRuns.authority,
      createdAt: calculationRuns.createdAt,
      outputs: calculationRuns.outputs,
    })
    .from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .innerJoin(calculationRuns, eq(calculationRuns.scenarioId, scenarios.id))
    .where(
      and(
        eq(sites.organizationId, organizationId),
        eq(calculationRuns.status, "succeeded"),
        isNotNull(calculationRuns.outputs),
        isNull(sites.deletedAt),
        isNull(scenarios.deletedAt),
      ),
    )
    .orderBy(scenarios.id, desc(calculationRuns.createdAt));

  return rows.map((row) => ({ ...row, outputs: row.outputs as PreviewResult }));
}
