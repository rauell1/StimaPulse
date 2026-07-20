import "server-only";
import { cache } from "react";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import {
  DEFAULT_SIZING_CATALOG,
  type SizingCatalog,
} from "@/domain/sizing/catalog";
import { logger } from "@/lib/observability/logger";

const catalogMemoryCache = new Map<string, { catalog: SizingCatalog; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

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
        ? {
            version: row.version,
            source: row.source,
            panels: row.panels as SizingCatalog["panels"],
            inverters: row.inverters as SizingCatalog["inverters"],
            batteries: row.batteries as SizingCatalog["batteries"],
            cables: row.cables as SizingCatalog["cables"],
            costBook: row.costBook as SizingCatalog["costBook"],
          }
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
