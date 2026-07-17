import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import {
  DEFAULT_SIZING_CATALOG,
  type SizingCatalog,
} from "@/domain/sizing/catalog";
import { logger } from "@/lib/observability/logger";

/**
 * Loads the active sizing catalog for a region from the database (the
 * runtime source of truth), falling back to the in-code
 * `DEFAULT_SIZING_CATALOG` when the database is empty or unreachable. The
 * catalog is a plain serializable object, safe to pass from a server
 * component to the client sizing engine.
 */
export async function loadSizingCatalog(
  region = "KE",
): Promise<SizingCatalog> {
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
    if (!row) return DEFAULT_SIZING_CATALOG;
    return {
      version: row.version,
      source: row.source,
      panels: row.panels as SizingCatalog["panels"],
      inverters: row.inverters as SizingCatalog["inverters"],
      batteries: row.batteries as SizingCatalog["batteries"],
      cables: row.cables as SizingCatalog["cables"],
      costBook: row.costBook as SizingCatalog["costBook"],
    };
  } catch (error) {
    logger.warn("sizing catalog load failed; using in-code fallback", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return DEFAULT_SIZING_CATALOG;
  }
}
