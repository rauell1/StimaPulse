import { writeFileSync } from "node:fs";
import postgres from "postgres";

/**
 * Read-only V1 snapshot export (docs/DATA_MIGRATION_PLAN.md §4 step 1).
 *
 * Usage:
 *   V1_SUPABASE_DB_URL=postgres://... npx tsx scripts/migration/export-snapshot.ts out.json
 *
 * Runs SELECTs only. Requires the V1 Supabase database URL (Settings →
 * Database → connection string). NEVER run against V1 without explicit
 * authorization; this script must not be wired into any startup path.
 */

async function main() {
  const url = process.env.V1_SUPABASE_DB_URL;
  const outFile = process.argv[2];
  if (!url || !outFile) {
    console.error("Usage: V1_SUPABASE_DB_URL=... npx tsx export-snapshot.ts <out.json>");
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const users = await sql`
      select u.id, u.email, (u.email_confirmed_at is not null) as email_verified,
             u.created_at::text
      from auth.users u`;
    const scenarios = await sql`
      select id, user_id, name, config, finance, performance, location,
             engineering, created_at::text, updated_at::text
      from public.saved_scenarios`;
    const runs = await sql`
      select id, user_id, scenario_id, name, solar_capacity_kw::float8,
             battery_capacity_kwh::float8, inverter_kw::float8, system_mode,
             location_name, latitude::float8, longitude::float8,
             total_minutes, summary_json, created_at::text
      from public.simulation_runs`;

    const snapshot = {
      snapshotId: `v1-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}`,
      exportedAt: new Date().toISOString(),
      source: "supabase:pnlylqdtaucoegotbycw",
      users,
      saved_scenarios: scenarios,
      simulation_runs: runs,
    };
    writeFileSync(outFile, JSON.stringify(snapshot, null, 1));
    console.log(
      JSON.stringify({
        wrote: outFile,
        users: users.length,
        saved_scenarios: scenarios.length,
        simulation_runs: runs.length,
      }),
    );
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
