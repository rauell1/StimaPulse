import { LegalAcceptanceCard } from "@/features/legal/acceptance-card";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { effectivePlan, PLANS, monthWindow, nextMonth } from "@/lib/billing/plans";
import { PlanForm } from "@/features/billing/plan-form";
import { requestPlanAction, cancelPlanRequestAction } from "@/features/billing/actions";
import { PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";

export const dynamic = "force-dynamic";
export default async function SubscriptionPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/sign-in");
  const org = context.organization;
  if (!org) redirect("/workspace");
  const plan = effectivePlan(org);
  const allowance = PLANS[plan];
  const month = monthWindow();
  const today = new Date().toISOString().slice(0, 10);
  const [usage, requests] = await Promise.all([
    db().execute(sql`SELECT coalesce(sum(used) FILTER (WHERE resource='plan-run' AND "window"=${month}),0)::int AS monthly,
      coalesce(sum(used) FILTER (WHERE resource='authoritative-run' AND "window"=${today}),0)::int AS daily
      FROM usage_counters WHERE organization_id=${org.id}::uuid AND resource IN ('plan-run','authoritative-run')`),
    db().execute(sql`SELECT id,requested_plan,status,created_at FROM plan_upgrade_requests WHERE organization_id=${org.id}::uuid ORDER BY created_at DESC LIMIT 10`),
  ]);
  const used = Number(usage.rows[0]?.monthly ?? 0);
  const daily = Number(usage.rows[0]?.daily ?? 0);
  const pending = requests.rows.find(row => row.status === "pending");
  const permanent = org.permanentEnterpriseAccess === true;
  const manage = org.role === "owner" || org.role === "admin";
  const payments = manage ? await db().execute(sql`SELECT id,currency,amount_minor,confirmed_at FROM manual_plan_payments WHERE organization_id=${org.id}::uuid ORDER BY confirmed_at DESC LIMIT 20`) : null;
  const expired = !!org.planExpiresAt && org.planExpiresAt <= new Date();
  const date = (value: string | Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(value));
  const remaining = Math.max(0, allowance.calculationsPerMonth - used);
  return <main className="subscription-page">
    <header className="ws-header"><p className="eyebrow"><span /> Billing</p><h1>Plan and usage</h1><p className="ws-muted">View your plan access and the workspace calculation allowance.</p></header>
    <section className="subscription-summary" aria-label="Current plan">
      <div><p className="subscription-label">Current plan</p><h2>{allowance.name}</h2><p className="subscription-org">{org.name}</p><p className="ws-muted">{permanent ? "Permanent Pro access for your verified platform administrator account. No payment or renewal is required." : expired ? "Paid access expired. Free allowances now apply." : plan === "free" ? "No subscription payment is required." : org.planExpiresAt ? <>Valid through {date(new Date(org.planExpiresAt.getTime() - 1))}. To renew, pay again through <a href={PRO_CHECKOUT_URL}>Tihada</a>.</> : "Existing paid access has no recorded expiry. Contact an administrator to confirm its renewal date."}</p></div>
      <div><p className="subscription-label">Calculations remaining this month</p><p className="subscription-usage"><strong>{remaining}</strong> of {allowance.calculationsPerMonth}</p><meter className="subscription-meter" aria-label="Calculations remaining this month" min={0} max={allowance.calculationsPerMonth} value={remaining} /><p className="ws-muted">{Math.max(0, allowance.calculationsPerDay - daily)} remaining today. Monthly allowance resets {date(nextMonth())} at 3:00 AM Nairobi time.</p></div>
    </section>
    <p className="subscription-note">Your draft and planning preview do not use your calculation allowance. Choosing Calculate results uses one calculation, even if you later cancel it or it does not finish. Opening saved results does not use another calculation. Everyone uses the same calculation method.</p>
    {pending && <section className="subscription-summary"><div><h2>Request pending</h2><p>We are reviewing your request for {PLANS.pro.name}. To pay, send KES {PRO_PRICE_KES} by M-Pesa through <a href={PRO_CHECKOUT_URL}>Tihada</a> using {context.user?.email ? <strong>{context.user.email}</strong> : "your sign-in email"}. We switch Pro on once the payment is confirmed.</p></div>{manage && <PlanForm action={cancelPlanRequestAction} label="Cancel request"><input type="hidden" name="requestId" value={String(pending.id)} /></PlanForm>}</section>}
    <LegalAcceptanceCard onlyWhenNeeded />
    <div className="subscription-plans">{Object.entries(PLANS).map(([tier, item]) => <section className={`subscription-card${tier === plan ? " is-current" : ""}`} key={tier}>
      <div className="subscription-card-head"><h2>{item.name}</h2>{tier === plan && <span className="subscription-badge">Current plan</span>}</div><p>{item.description}</p><p className="subscription-allowance"><strong>{item.calculationsPerMonth}</strong> calculations per month{tier !== "free" && <> · KES {PRO_PRICE_KES} a month while in testing</>}</p>
      {tier === "free" ? <p className="ws-muted">Planning previews, saved results and data exports.</p> : <p className="ws-muted">Word and PDF proposals, custom tariffs, optimization, procurement, fleet and financial tools.</p>}
      {tier !== "free" && manage && !pending && !permanent && <PlanForm action={requestPlanAction} label={tier === plan ? "Request renewal" : "Request this plan"}><input type="hidden" name="requestedPlan" value={tier} /></PlanForm>}
    </section>)}</div>
    {!manage && !permanent && <p>Ask your organization owner or administrator to request an upgrade.</p>}
    <p className="subscription-note">Pro is paid by M-Pesa through <a href={PRO_CHECKOUT_URL}>Tihada</a>. Requesting a plan does not charge you or activate paid access. Once payment is confirmed, an administrator records it and your organization receives an email. After expiry, you keep your projects and results with Free allowances.</p>
    {requests.rows.length > 0 && <section><h2>Recent requests</h2><ul>{requests.rows.map(row => <li key={String(row.id)}>{date(String(row.created_at))}: {PLANS.pro.name} - {String(row.status)}</li>)}</ul></section>}
    {payments && payments.rows.length > 0 && <section><h2>Payment confirmations</h2><p>External payments confirmed by a StimaPulse administrator. These acknowledgements are not tax invoices.</p><ul>{payments.rows.map(row => <li key={String(row.id)}>{date(String(row.confirmed_at))}: <a href={`/api/billing/receipts/${row.id}`}>Download payment confirmation (PDF)</a></li>)}</ul></section>}
    <Link className="text-link" href="/workspace/projects">Back to projects</Link>
  </main>;
}
