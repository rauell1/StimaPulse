import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { PlanForm } from "@/features/billing/plan-form";
import { supportAction } from "@/features/customer-success/actions";
import { shortReference, ticketStatusLabel } from "@/features/customer-success/labels";
export const dynamic = "force-dynamic";
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const context = await getWorkspaceContext(); if (!context?.organization) redirect("/auth/sign-in");
  if (!await customerWorkflowsAvailable()) return <main><h1>Support</h1><p>Support setup is being completed. Contact <a href="mailto:support@stimapulse.com">support@stimapulse.com</a>.</p></main>;
  const { reference } = await searchParams; const safeReference = reference && /^[a-zA-Z0-9_-]{1,100}$/.test(reference) ? reference : "";
  const tickets = await db().execute(sql`SELECT id,subject,status,created_at FROM support_tickets WHERE organization_id=${context.organization.id}::uuid AND auth_user_id=${context.authUserId} ORDER BY created_at DESC LIMIT 50`);
  return <main className="subscription-page"><header className="ws-header"><p className="eyebrow"><span /> Help</p><h1>Support</h1><p className="ws-muted">Report a problem or request help. Both StimaPulse administrators are notified. For urgent assistance, contact <a href="mailto:support@stimapulse.com">support@stimapulse.com</a>.</p></header><section className="subscription-card"><h2>Report a problem</h2><p className="ws-muted">Include what you expected and what happened. Do not include passwords, API keys or sensitive customer documents.</p><PlanForm action={supportAction} label="Send request"><label>Subject<input name="subject" minLength={3} maxLength={160} required /></label><label>What happened?<textarea name="message" minLength={10} maxLength={4000} rows={6} required /></label><label>Error reference (optional)<input name="errorReference" maxLength={100} defaultValue={safeReference} /></label></PlanForm></section><section><h2>Your requests</h2>{!tickets.rows.length && <div className="subscription-card"><p className="ws-muted">No requests yet.</p></div>}{tickets.rows.map(row => <article className="subscription-card" key={String(row.id)}><h3>{String(row.subject)}</h3><p>Status: {ticketStatusLabel(row.status)}</p><p className="support-reference ws-muted"><small title={String(row.id)}>Reference {shortReference(row.id)}</small></p></article>)}</section></main>;
}
