import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { PLANS, monthWindow, nextMonth } from "@/lib/billing/plans";
import { PlanForm } from "@/features/billing/plan-form";
import { cancelPlanRequestAction } from "@/features/billing/actions";

export const dynamic = "force-dynamic";
export default async function SubscriptionPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/sign-in");
  const org = context.organization;
  if (!org) redirect("/workspace");
  const allowance = PLANS.free;
  const month = monthWindow();
  const today = new Date().toISOString().slice(0, 10);
  const [usage, requests] = await Promise.all([
    db().execute(sql`SELECT coalesce(sum(used) FILTER (WHERE resource='plan-run' AND "window"=${month}),0)::int AS monthly,
      coalesce(sum(used) FILTER (WHERE resource='authoritative-run' AND "window"=${today}),0)::int AS daily
      FROM usage_counters WHERE organization_id=${org.id}::uuid AND resource IN ('plan-run','authoritative-run')`),
    db().execute(sql`SELECT id,status,created_at FROM plan_upgrade_requests WHERE organization_id=${org.id}::uuid AND status='pending' ORDER BY created_at DESC LIMIT 1`),
  ]);
  const used = Number(usage.rows[0]?.monthly ?? 0);
  const daily = Number(usage.rows[0]?.daily ?? 0);
  const pending = requests.rows[0];
  const manage = org.role === "owner" || org.role === "admin";
  const date = (value: string | Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(value));
  const remaining = Math.max(0, allowance.calculationsPerMonth - used);
  return <main className="subscription-page">
    <header className="ws-header"><p className="eyebrow"><span /> Usage</p><h1>Free access and usage</h1><p className="ws-muted">Every StimaPulse feature is available to every signed-in workspace at no subscription cost.</p></header>
    <section className="subscription-summary" aria-label="Workspace access and usage">
      <div><p className="subscription-label">Workspace access</p><h2>Free, with every feature included</h2><p className="subscription-org">{org.name}</p><p className="ws-muted">No payment, paid plan or upgrade is required. Existing plan and payment records are retained for history only.</p></div>
      <div><p className="subscription-label">Calculations remaining this month</p><p className="subscription-usage"><strong>{remaining}</strong> of {allowance.calculationsPerMonth}</p><meter className="subscription-meter" aria-label="Calculations remaining this month" min={0} max={allowance.calculationsPerMonth} value={remaining} /><p className="ws-muted">{Math.max(0, allowance.calculationsPerDay - daily)} remain today. Monthly allowance resets {date(nextMonth())} at 3:00 AM Nairobi time.</p></div>
    </section>
    <p className="subscription-note">Calculation, optimization and proposal-video limits are technical fair-use safeguards, not paid-plan restrictions. Your draft and planning previews do not use the calculation allowance; opening saved results does not use another calculation.</p>
    {pending && <section className="subscription-summary"><div><h2>Old paid-plan request</h2><p>Paid plans have been retired. Your workspace already has full feature access, and no payment is needed.</p></div>{manage && <PlanForm action={cancelPlanRequestAction} label="Cancel old request"><input type="hidden" name="requestId" value={String(pending.id)} /></PlanForm>}</section>}
    <section className="subscription-card">
      <div className="subscription-card-head"><h2>All workspace tools</h2><span className="subscription-badge">Included</span></div>
      <p>Designs, calculations, Word and PDF proposals, custom tariffs, optimization, project finance, monitoring, fleet planning, exports and proposal videos.</p>
    </section>
    <Link className="text-link" href="/workspace/projects">Back to projects</Link>
  </main>;
}
