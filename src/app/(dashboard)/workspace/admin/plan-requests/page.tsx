import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { PlanForm } from "@/features/billing/plan-form";
import { declinePlanRequestAction, retryPlanEmailAction } from "@/features/billing/actions";
import { privilegedDenial } from "@/lib/privileged-access";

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
    db().execute(sql`SELECT n.id,n.recipient,n.status,n.kind,n.attempts,o.name FROM plan_email_outbox n JOIN organizations o ON o.id=n.organization_id WHERE n.status<>'sent' AND n.kind IN ('support-request','support-confirmed') ORDER BY n.created_at DESC LIMIT 50`),
  ]);
  return <main className="subscription-page admin-page">
    <header><h1>Legacy billing history</h1><p className="ws-muted">All workspace features are free. Paid plan requests and activations have been retired; historical records remain available below.</p></header>
    {privilegedDenial(data) === "reauthentication_required" && <p role="alert">Sign out and sign in again before closing a historical request.</p>}
    <section><h2 className="admin-section-title">Historical plan requests</h2>{!requests.rows.length && <p>No plan requests yet.</p>}
      <div className="subscription-plans">{requests.rows.map(row => <section className="subscription-card" key={String(row.id)}>
        <h3>{String(row.name)}</h3><p>{String(row.requester_email)} requested a paid plan.</p><p>Status: <span className="admin-status">{REQUEST_STATUS[String(row.status)] ?? String(row.status)}</span></p>
        <p>Workspace access: Free. Historical stored tier: {String(row.plan_tier)}.
          {row.plan_expires_at ? ` Historical expiry: ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(new Date(String(row.plan_expires_at)).getTime() - 1))}.` : ""}</p>
        {row.status === "pending" && <>
          <p className="field-hint">This request cannot activate paid features. You may close the historical request.</p>
          <PlanForm action={declinePlanRequestAction} variant="secondary" label="Close request" confirmMessage={`Close the historical plan request from ${String(row.name)}? Workspace access remains free.`}><input type="hidden" name="requestId" value={String(row.id)} /></PlanForm>
        </>}
      </section>)}</div>
    </section>
    <section><h2 className="admin-section-title">Support email delivery</h2><p>{notifications.rows.length ? "Pending or failed support emails are listed below. The scheduled delivery job retries automatically." : "No outstanding support emails."}</p>
      {notifications.rows.map(row => <div className="subscription-card" key={String(row.id)}><p>{String(row.name)}: {String(row.kind)} to {String(row.recipient)} - {String(row.status)} ({Number(row.attempts)} attempts)</p>
        {row.status === "failed" && <><p>A delivery may have succeeded without its receipt being saved. A manual retry can send a duplicate. Check delivery and fix email settings first.</p><PlanForm action={retryPlanEmailAction} label="Retry notification"><input type="hidden" name="notificationId" value={String(row.id)} /></PlanForm></>}
      </div>)}
    </section>
    <section><h2 className="admin-section-title">Historical confirmed payments</h2>{!payments.rows.length ? <p className="field-hint">No historical payments.</p> : <div className="subscription-table-wrap"><table><thead><tr><th>Organization</th><th>Reference</th><th>Amount</th><th>Historical tier</th><th>Recorded expiry</th><th>Confirmed by</th></tr></thead><tbody>{payments.rows.map(row => <tr key={String(row.id)}><td>{String(row.name)}</td><td>{String(row.payment_reference)}</td><td>{new Intl.NumberFormat("en-GB", { style: "currency", currency: String(row.currency), currencyDisplay: "code" }).format(Number(row.amount_minor) / 10 ** (new Intl.NumberFormat("en-GB", { style: "currency", currency: String(row.currency) }).resolvedOptions().maximumFractionDigits ?? 2))}</td><td>{String(row.plan_tier)}</td><td>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(new Date(String(row.expires_at)).getTime() - 1))}</td><td>{String(row.confirmed_by_label)}</td></tr>)}</tbody></table></div>}</section>
    <Link className="text-link" href="/workspace/admin/organizations">Manage organizations</Link>
  </main>;
}
