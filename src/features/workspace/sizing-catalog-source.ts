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

/**
 * Loads the active sizing catalog for a region from the database (the
 * runtime source of truth), falling back to the in-code
 * `DEFAULT_SIZING_CATALOG` when the database is empty or unreachable. The
 * catalog is a plain serializable object, safe to pass from a server
 * component to the client sizing engine.
 *
 * Caching is deliberately per-request only. React's `cache` dedupes the
 * query across one render pass; there is no cross-request memo because
 * this runs on serverless instances that hold independent memory. A
 * process-local TTL cache could not be invalidated on the instances that
 * did not serve the admin write, so a price edit would keep serving stale
 * figures from every other instance until its timer lapsed. One indexed
 * read per request buys correctness: an admin edit is live immediately,
 * everywhere.
 */
export const loadSizingCatalog = cache(
  async (region = "KE"): Promise<SizingCatalog> => {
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
      if (!row) return DEFAULT_SIZING_CATALOG;

      try {
        return normalizeStoredSizingCatalog(row);
      } catch (error) {
        // A stored row that fails validation is a data incident, not a
        // routine miss: every price silently reverts to the in-code
        // default until it is fixed. Log it loudly enough to notice.
        logger.error("stored sizing catalog failed validation", {
          region,
          version: row.version,
          reason: error instanceof Error ? error.message : "unknown",
        });
        return DEFAULT_SIZING_CATALOG;
      }
    } catch (error) {
      logger.warn("sizing catalog load failed; using in-code fallback", {
        reason: error instanceof Error ? error.message : "unknown",
      });
      return DEFAULT_SIZING_CATALOG;
    }
  },
);
