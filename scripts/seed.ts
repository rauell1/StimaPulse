import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { desc, eq, sql } from "drizzle-orm";
import { regionalPresets, sizingCatalogs } from "../src/db/schema";
import { regionalPresetSeeds } from "../src/db/seed/regional-presets";
import { sizingCatalogSeeds } from "../src/db/seed/sizing-catalog";

/**
 * Idempotent seed for reference data (regional presets, sizing catalogs).
 * Usage: DATABASE_URL=postgres://... npx tsx scripts/seed.ts
 *
 * Records are versioned and keyed on (slug, version); re-running skips rows
 * that already exist and never mutates existing versions.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  const db = drizzle({ client: neon(url) });

  let presetInserted = 0;
  let presetSkipped = 0;
  for (const seed of regionalPresetSeeds) {
    const result = await db
      .insert(regionalPresets)
      .values({
        slug: seed.slug,
        version: seed.version,
        countryCode: seed.countryCode,
        utility: seed.utility,
        currency: seed.currency,
        nominalVoltageV: seed.nominalVoltageV,
        frequencyHz: seed.frequencyHz,
        gridEmissionsKgCo2PerKwh: seed.gridEmissionsKgCo2PerKwh,
        data: seed.data,
        source: seed.source,
        sourceUrl: seed.sourceUrl,
        lastReviewed: seed.lastReviewed,
        completeness: seed.completeness,
      })
      .onConflictDoNothing({
        target: [regionalPresets.slug, regionalPresets.version],
      })
      .returning({ id: regionalPresets.id });
    if (result.length > 0) presetInserted++;
    else presetSkipped++;
  }
  console.log(
    JSON.stringify({
      seeded: "regional_presets",
      inserted: presetInserted,
      skipped: presetSkipped,
    }),
  );

  // A newly seeded catalog version becomes the row the app serves, so any
  // price the operator edited through the admin dashboard on the previous
  // version stops being used. That is intended, but it must never be
  // silent: warn loudly enough to be seen in the deploy log.
  for (const seed of sizingCatalogSeeds) {
    const existing = await db
      .select({
        version: sizingCatalogs.version,
        governance: sizingCatalogs.governance,
      })
      .from(sizingCatalogs)
      .where(eq(sizingCatalogs.slug, seed.slug))
      .orderBy(desc(sizingCatalogs.createdAt))
      .limit(1);

    const live = existing[0];
    if (!live || live.version === seed.version) continue;
    const governance = live.governance as {
      operatorEditedAt?: string | null;
      auditLog?: unknown[];
    } | null;
    if (!governance?.operatorEditedAt) continue;

    console.warn(
      JSON.stringify({
        warning: "operator_catalog_edits_superseded",
        slug: seed.slug,
        supersededVersion: live.version,
        newVersion: seed.version,
        lastOperatorEditAt: governance.operatorEditedAt,
        recordedEdits: Array.isArray(governance.auditLog)
          ? governance.auditLog.length
          : 0,
        detail:
          "Admin dashboard price edits on the superseded version are no longer served. Re-apply them or fold them into the seed.",
      }),
    );
  }

  let catalogInserted = 0;
  let catalogSkipped = 0;
  for (const seed of sizingCatalogSeeds) {
    const result = await db
      .insert(sizingCatalogs)
      .values({
        slug: seed.slug,
        version: seed.version,
        region: seed.region,
        currency: seed.currency,
        source: seed.source,
        governance: seed.governance,
        panels: seed.panels,
        inverters: seed.inverters,
        batteries: seed.batteries,
        cables: seed.cables,
        costBook: seed.costBook,
      })
      .onConflictDoNothing({
        target: [sizingCatalogs.slug, sizingCatalogs.version],
        where: sql`${sizingCatalogs.organizationId} IS NULL`,
      })
      .returning({ id: sizingCatalogs.id });
    if (result.length > 0) catalogInserted++;
    else catalogSkipped++;
  }
  console.log(
    JSON.stringify({
      seeded: "sizing_catalogs",
      inserted: catalogInserted,
      skipped: catalogSkipped,
    }),
  );
}

main().catch((error) => {
  const msg = error instanceof Error ? error.message : String(error);
  if (process.env.VERCEL) {
    // Inside a Vercel build the seed must succeed — the catalog won't be
    // available in production otherwise.
    console.error(msg);
    process.exit(1);
  }
  // Outside Vercel (CI, local) the database may not be reachable; warn and
  // exit cleanly so `npm run build` does not break CI.
  console.warn(`[seed] Skipped – database not reachable outside Vercel builds: ${msg}`);
});
