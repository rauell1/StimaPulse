import postgres from "postgres";

/**
 * Read-only V1 inventory (docs/DATA_MIGRATION_PLAN.md §1, runbook step A).
 * SELECT-only. Usage: V1_SUPABASE_DB_URL=... npx tsx scripts/migration/inventory.ts
 */

async function main() {
  const url = process.env.V1_SUPABASE_DB_URL;
  if (!url) throw new Error("V1_SUPABASE_DB_URL is required.");
  const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 20 });

  try {
    const tables = await sql`
      select relname as table, n_live_tup::int as approx_rows
      from pg_stat_user_tables where schemaname = 'public'
      order by relname`;

    const [users] = await sql`
      select count(*)::int as total,
             count(*) filter (where email_confirmed_at is not null)::int as verified
      from auth.users`;

    const dupEmails = await sql`
      select lower(trim(email)) as email, count(*)::int as n
      from auth.users group by 1 having count(*) > 1`;

    const [scenarios] = await sql`
      select count(*)::int as total,
             count(*) filter (where user_id not in (select id from auth.users))::int as orphaned,
             count(distinct user_id)::int as owners
      from public.saved_scenarios`;

    const [runs] = await sql`
      select count(*)::int as total,
             count(*) filter (where scenario_id is null)::int as unlinked,
             count(*) filter (where scenario_id is not null and scenario_id not in (select id from public.saved_scenarios))::int as orphan_refs,
             count(*) filter (where summary_json is null)::int as no_summary
      from public.simulation_runs`;

    const [orgs] = await sql`
      select (select count(*)::int from public.organizations) as organizations,
             (select count(*)::int from public.org_members) as members`;

    console.log(
      JSON.stringify(
        { tables, users, duplicateEmails: dupEmails, scenarios: scenarios, simulationRuns: runs, orgUsage: orgs },
        null,
        1,
      ),
    );
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
