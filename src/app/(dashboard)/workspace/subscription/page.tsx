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
    <main className="subscription-page">
      <header className="ws-header">
        <p className="eyebrow"><span /> Open Source Edition</p>
        <h1>Workspace usage</h1>
        <p className="ws-muted">
          StimaPulse is free and open source. Every engineering, simulation, finance, optimization, and proposal export feature is unlocked for {org.name}.
        </p>
      </header>
      <section className="subscription-summary" aria-label="Workspace edition">
        <div>
          <p className="subscription-label">Edition</p>
          <h2>{allowance.name}</h2>
          <p className="subscription-org">{org.name}</p>
          <p className="ws-muted">
            Full access to 8,760-hour chronological simulations, Word (.docx) and PDF client proposals, Excel workbooks, project finance, optimization studies, and team collaboration.
          </p>
        </div>
        <div>
          <p className="subscription-label">Calculations this month</p>
          <p className="subscription-usage"><strong>{used}</strong> run ({remaining} remaining)</p>
          <meter className="subscription-meter" aria-label="Calculations remaining this month" min={0} max={allowance.calculationsPerMonth} value={remaining} />
          <p className="ws-muted">
            {daily} run today (safety cap {allowance.calculationsPerDay}/day). Counter resets {date(nextMonth())}.
          </p>
        </div>
      </section>
      <p className="subscription-note">
        Live previews in Design Studio never consume calculation counters. Authoritative 8,760-hour runs are cached and can be reopened or exported to Word, PDF, Excel, and CSV as many times as needed.
      </p>
      <Link className="text-link" href="/workspace/projects">Back to projects</Link>
    </main>
  );
}
