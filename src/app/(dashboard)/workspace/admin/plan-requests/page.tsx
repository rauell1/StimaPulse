import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { PlanForm } from "@/features/billing/plan-form";
import { PaymentFields } from "@/features/billing/payment-fields";
import { confirmPlanPaymentAction, declinePlanRequestAction, retryPlanEmailAction } from "@/features/billing/actions";
import { privilegedDenial } from "@/lib/privileged-access";
import { effectivePlan, PLANS } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
const REQUEST_STATUS: Record<string, string> = { pending: "Waiting for review", approved: "Approved", declined: "Declined", denied: "Declined", cancelled: "Cancelled" };

export default async function PlanRequestsPage() {
  const { data } = await auth.getSession();
  if (!data?.user?.emailVerified || !isSuperAdmin(data.user.email)) redirect("/auth/sign-in");
  const [requests, payments, notifications] = await Promise.all([
    db().execute(sql`SELECT r.*,o.name,o.plan_tier,o.plan_expires_at FROM plan_upgrade_requests r JOIN organizations o ON o.id=r.organization_id ORDER BY (r.status='pending') DESC,r.created_at DESC LIMIT 100`),
    db().execute(sql`SELECT p.*,o.name,coalesce(to_jsonb(a)->>'name',a.email,'Former administrator') AS confirmed_by_label
      FROM manual_plan_payments p JOIN organizations o ON o.id=p.organization_id LEFT JOIN neon_auth."user" a ON a.id::text=p.confirmed_by
      ORDER BY p.confirmed_at DESC LIMIT 50`),
    db().execute(sql`SELECT n.id,n.recipient,n.status,n.kind,n.attempts,o.name FROM plan_email_outbox n JOIN organizations o ON o.id=n.organization_id WHERE n.status<>'sent' ORDER BY n.created_at DESC LIMIT 50`),
  ]);
  return <main className="subscription-page admin-page">
    <header><h1>Plan requests and payments</h1><p className="ws-muted">Upgrade requests go to the platform administrators. Confirm payment externally before activating a plan.</p></header>
    {privilegedDenial(data) === "reauthentication_required" && <p role="alert">Sign out and sign in again before confirming payments or reviewing requests.</p>}
    <section><h2 className="admin-section-title">Requests</h2>{!requests.rows.length && <p>No plan requests yet.</p>}
      <div className="subscription-plans">{requests.rows.map(row => <section className="subscription-card" key={String(row.id)}>
        <h3>{String(row.name)}</h3><p>{String(row.requester_email)} requested {PLANS.pro.name}.</p><p>Status: <span className="admin-status">{REQUEST_STATUS[String(row.status)] ?? String(row.status)}</span></p>
        <p>Current plan: {PLANS[effectivePlan({ planTier: String(row.plan_tier), planExpiresAt: row.plan_expires_at ? new Date(String(row.plan_expires_at)) : null })].name}.
          {row.plan_expires_at ? ` Recorded paid access through ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(new Date(String(row.plan_expires_at)).getTime() - 1))}.` : ""}</p>
        {row.status === "pending" && <>
          <details className="admin-action-details"><summary>Record payment and activate</summary><PlanForm action={confirmPlanPaymentAction} label="Confirm payment and activate" confirmMessage={`Record this payment for ${String(row.name)} and switch them to Pro now? The payment reference can only be used once.`}><input type="hidden" name="orgId" value={String(row.organization_id)} /><input type="hidden" name="requestId" value={String(row.id)} /><input type="hidden" name="planTier" value="pro" /><PaymentFields /></PlanForm></details>
          <PlanForm action={declinePlanRequestAction} variant="secondary" label="Decline request" confirmMessage={`Decline the plan request from ${String(row.name)}? Their plan stays as it is.`}><input type="hidden" name="requestId" value={String(row.id)} /></PlanForm>
        </>}
      </section>)}</div>
    </section>
    <section><h2 className="admin-section-title">Email delivery</h2><p>{notifications.rows.length ? "Pending or failed emails are listed below. The scheduled delivery job retries automatically." : "No outstanding plan emails."}</p>
      {notifications.rows.map(row => <div className="subscription-card" key={String(row.id)}><p>{String(row.name)}: {String(row.kind)} to {String(row.recipient)} - {String(row.status)} ({Number(row.attempts)} attempts)</p>
        {row.status === "failed" && <><p>A delivery may have succeeded without its receipt being saved. A manual retry can send a duplicate. Check delivery and fix email settings first.</p><PlanForm action={retryPlanEmailAction} label="Retry notification"><input type="hidden" name="notificationId" value={String(row.id)} /></PlanForm></>}
      </div>)}
    </section>
    <section><h2 className="admin-section-title">Recent confirmed payments</h2>{!payments.rows.length ? <p className="field-hint">No confirmed payments yet.</p> : <div className="subscription-table-wrap"><table><thead><tr><th>Organization</th><th>Reference</th><th>Amount</th><th>Plan</th><th>Valid through</th><th>Confirmed by</th></tr></thead><tbody>{payments.rows.map(row => <tr key={String(row.id)}><td>{String(row.name)}</td><td>{String(row.payment_reference)}</td><td>{new Intl.NumberFormat("en-GB", { style: "currency", currency: String(row.currency), currencyDisplay: "code" }).format(Number(row.amount_minor) / 10 ** (new Intl.NumberFormat("en-GB", { style: "currency", currency: String(row.currency) }).resolvedOptions().maximumFractionDigits ?? 2))}</td><td>{PLANS[effectivePlan({ planTier: String(row.plan_tier), planExpiresAt: null })].name}</td><td>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(new Date(String(row.expires_at)).getTime() - 1))}</td><td>{String(row.confirmed_by_label)}</td></tr>)}</tbody></table></div>}</section>
    <Link className="text-link" href="/workspace/admin/organizations">Manage organizations</Link>
  </main>;
}
