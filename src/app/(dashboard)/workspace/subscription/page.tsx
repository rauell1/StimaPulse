import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { PLANS, monthWindow, nextMonth } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workspace usage" };

export default async function SubscriptionPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/sign-in");
  const org = context.organization;
  if (!org) redirect("/workspace");

  const allowance = PLANS.pro;
  const month = monthWindow();
  const today = new Date().toISOString().slice(0, 10);
  let used = 0;
  let daily = 0;
  try {
    const usage = await db().execute(sql`SELECT coalesce(sum(used) FILTER (WHERE resource='plan-run' AND "window"=${month}),0)::int AS monthly,
      coalesce(sum(used) FILTER (WHERE resource='authoritative-run' AND "window"=${today}),0)::int AS daily
      FROM usage_counters WHERE organization_id=${org.id}::uuid AND resource IN ('plan-run','authoritative-run')`);
    used = Number(usage.rows[0]?.monthly ?? 0);
    daily = Number(usage.rows[0]?.daily ?? 0);
  } catch {
    used = 0;
    daily = 0;
  }

  const date = (value: string | Date) =>
    new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(value));
  const remaining = Math.max(0, allowance.calculationsPerMonth - used);

  return (
    <main className="usage-page">
      <header className="usage-head">
        <h1>Workspace <em>usage</em></h1>
        <p>StimaPulse is free and open source. Every feature is unlocked for {org.name}.</p>
      </header>

      <section className="usage-figures" aria-label="Calculations">
        <div className="usage-figure is-main">
          <span>Calculations this month</span>
          <strong>{used.toLocaleString("en-GB")}</strong>
          <meter aria-label="Calculations used this month" min={0} max={allowance.calculationsPerMonth} value={used} />
          <small>{remaining.toLocaleString("en-GB")} of {allowance.calculationsPerMonth.toLocaleString("en-GB")} left</small>
        </div>
        <div className="usage-figure">
          <span>Today</span>
          <strong>{daily}</strong>
          <small>Safety cap {allowance.calculationsPerDay} a day</small>
        </div>
        <div className="usage-figure">
          <span>Counter resets</span>
          <strong className="is-date">{date(nextMonth())}</strong>
          <small>Unused runs do not carry over</small>
        </div>
      </section>

      <section className="usage-rows" aria-labelledby="usage-edition-title">
        <h2 id="usage-edition-title">Your edition</h2>
        <dl>
          <div><dt>Edition</dt><dd>{allowance.name}<small>{org.name}</small></dd></div>
          <div><dt>Included</dt><dd>8,760-hour simulations, Word and PDF proposals, Excel workbooks, project finance, optimization studies and team collaboration.</dd></div>
          <div><dt>What counts</dt><dd>Only authoritative 8,760-hour runs. Live previews in Design Studio are free, and saved runs can be reopened or exported to Word, PDF, Excel and CSV as often as you like.</dd></div>
        </dl>
      </section>

      <Link className="text-link" href="/workspace/projects">Back to projects</Link>
    </main>
  );
}
