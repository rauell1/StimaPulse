import { readFileSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { count, eq } from "drizzle-orm";
import {
  organizations,
  sites,
  scenarios,
  assumptionSets,
  calculationRuns,
  v1IdentityMap,
} from "../../src/db/schema";
import { v1SnapshotSchema } from "./snapshot-schema";
import { transform } from "./transform";

/**
 * V1 → V2 import (docs/DATA_MIGRATION_PLAN.md §2, §4).
 *
 * Usage:
 *   TARGET_DATABASE_URL=postgres://neon-branch npx tsx scripts/migration/import.ts snapshot.json [--dry-run]
 *
 * Properties (enforced here, verified by the reconciliation output):
 * - Idempotent: V1 primary keys are preserved; synthesized rows use
 *   deterministic UUIDs; every insert is ON CONFLICT DO NOTHING. Re-running
 *   or restarting after a crash cannot duplicate data.
 * - Quarantined by construction: imported organizations have NO members
 *   until a user claims them through the verified-email flow, so nothing
 *   imported is visible to anyone beforehand.
 * - Honest labeling: imported runs are engine "safaricharge-v1-import",
 *   authority "illustrative" — V1 persisted only summaries, so these can
 *   never be reproduced and must never read as calculations of record.
 * - Observable: an exception report and a reconciliation report are always
 *   written, dry-run or not.
 */

async function main() {
  const url = process.env.TARGET_DATABASE_URL;
  const file = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");
  if (!url || !file) {
    console.error("Usage: TARGET_DATABASE_URL=... npx tsx import.ts <snapshot.json> [--dry-run]");
    process.exit(1);
  }

  const snapshot = v1SnapshotSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const t = transform(snapshot);

  const plan = {
    snapshotId: snapshot.snapshotId,
    dryRun,
    source: {
      users: snapshot.users.length,
      saved_scenarios: snapshot.saved_scenarios.length,
      simulation_runs: snapshot.simulation_runs.length,
    },
    toImport: {
      organizations: t.orgRows.length,
      identity_map: t.identityRows.length,
      sites: t.siteRows.length,
      scenarios: t.scenarioRows.length,
      assumption_sets: t.assumptionRows.length,
      calculation_runs: t.runRows.length,
    },
    exceptions: t.exceptions,
  };

  if (dryRun) {
    writeFileSync(`migration-report-${snapshot.snapshotId}-dryrun.json`, JSON.stringify(plan, null, 1));
    console.log(JSON.stringify({ ...plan, wrote: `migration-report-${snapshot.snapshotId}-dryrun.json` }, null, 1));
    return;
  }

  const db = drizzle({ client: neon(url) });
  const inserted: Record<string, number> = {};
  async function upsert<T extends Record<string, unknown>>(
    label: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    table: any,
    rows: T[],
  ) {
    if (rows.length === 0) {
      inserted[label] = 0;
      return;
    }
    const result = (await db
      .insert(table)
      .values(rows)
      .onConflictDoNothing()
      .returning()) as unknown[];
    inserted[label] = result.length;
  }

  await upsert("organizations", organizations, t.orgRows);
  await upsert("identity_map", v1IdentityMap, t.identityRows);
  await upsert("sites", sites, t.siteRows);
  await upsert("scenarios", scenarios, t.scenarioRows);
  await upsert("assumption_sets", assumptionSets, t.assumptionRows);
  await upsert("calculation_runs", calculationRuns, t.runRows);

  // Reconciliation: target-side counts for imported entities.
  const [identityCount] = await db
    .select({ n: count() })
    .from(v1IdentityMap)
    .where(eq(v1IdentityMap.sourceSnapshot, snapshot.snapshotId));
  const [importRuns] = await db
    .select({ n: count() })
    .from(calculationRuns)
    .where(eq(calculationRuns.engineName, "safaricharge-v1-import"));

  const report = {
    ...plan,
    insertedThisRun: inserted,
    targetTotals: {
      identity_map_for_snapshot: identityCount?.n ?? 0,
      v1_import_runs: importRuns?.n ?? 0,
    },
    reconciliation: {
      identityComplete: (identityCount?.n ?? 0) === snapshot.users.length,
      runsWithinSource:
        (importRuns?.n ?? 0) <= snapshot.simulation_runs.length,
    },
  };
  const outName = `migration-report-${snapshot.snapshotId}.json`;
  writeFileSync(outName, JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ ...report, wrote: outName }, null, 1));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
