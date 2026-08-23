import "server-only";
import { cache } from "react";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import {
  DEFAULT_SIZING_CATALOG,
  type SizingCatalog,
} from "@/domain/sizing/catalog";
import { normalizeStoredSizingCatalog } from "@/domain/sizing/catalog-governance";
import { logger } from "@/lib/observability/logger";

const catalogMemoryCache = new Map<string, { catalog: SizingCatalog; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function clearCatalogCache(region?: string) {
  if (region) catalogMemoryCache.delete(region);
  else catalogMemoryCache.clear();
}

/**
 * Loads the active sizing catalog for a region from the database (the
 * runtime source of truth), falling back to the in-code
 * `DEFAULT_SIZING_CATALOG` when the database is empty or unreachable. The
 * catalog is a plain serializable object, safe to pass from a server
 * component to the client sizing engine.
 */
export const loadSizingCatalog = cache(
  async (region = "KE"): Promise<SizingCatalog> => {
    const cached = catalogMemoryCache.get(region);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.catalog;
    }

    try {
      const rows = await db()
        .select({
          version: sizingCatalogs.version,
          source: sizingCatalogs.source,
          governance: sizingCatalogs.governance,
          panels: sizingCatalogs.panels,
          inverters: sizingCatalogs.inverters,
          batteries: sizingCatalogs.batteries,
          cables: sizingCatalogs.cables,
          costBook: sizingCatalogs.costBook,
        })
        .from(sizingCatalogs)
        .where(
          and(
            eq(sizingCatalogs.region, region),
            eq(sizingCatalogs.isActive, true),
          ),
        )
        .orderBy(desc(sizingCatalogs.createdAt))
        .limit(1);

      const row = rows[0];
      const result: SizingCatalog = row
        ? normalizeStoredSizingCatalog(row)
        : DEFAULT_SIZING_CATALOG;

      catalogMemoryCache.set(region, {
        catalog: result,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });

      return result;
    } catch (error) {
      logger.warn("sizing catalog load failed; using in-code fallback", {
        reason: error instanceof Error ? error.message : "unknown",
      });
      return DEFAULT_SIZING_CATALOG;
    }
  },
);
