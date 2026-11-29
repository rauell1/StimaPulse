import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { PlanForm } from "@/features/billing/plan-form";
import { supportAction } from "@/features/customer-success/actions";
import { shortReference, ticketStatusLabel } from "@/features/customer-success/labels";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support" };

const SUPPORT_EMAIL = "support@stimapulse.com";

const date = (value: unknown) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Nairobi" }).format(new Date(String(value)));

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  if (!await customerWorkflowsAvailable()) {
    return (
      <main className="support-page">
        <header className="support-head">
          <h1>Support</h1>
          <p>Support setup is being completed. Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we will help.</p>
        </header>
      </main>
    );
  }
  const { reference } = await searchParams;
  const safeReference = reference && /^[a-zA-Z0-9_-]{1,100}$/.test(reference) ? reference : "";
  const tickets = await db().execute(sql`SELECT id,subject,status,created_at FROM support_tickets WHERE organization_id=${context.organization.id}::uuid AND auth_user_id=${context.authUserId} ORDER BY created_at DESC LIMIT 50`);

  return (
    <main className="support-page">
      <header className="support-head">
        <h1>How can we <em>help?</em></h1>
        <p>Tell us what went wrong and a StimaPulse administrator will reply. For anything urgent, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </header>
      <div className="support-layout">
        <section className="support-form" aria-labelledby="support-form-title">
          <h2 id="support-form-title">Report a problem</h2>
          <p className="support-hint">Say what you expected and what happened instead. Leave out passwords, API keys and sensitive customer documents.</p>
          <PlanForm action={supportAction} label="Send request">
            <label>Subject<input name="subject" minLength={3} maxLength={160} required placeholder="Proposal export stops at 80%" /></label>
            <label>What happened?<textarea name="message" minLength={10} maxLength={4000} rows={6} required /></label>
            <label><span>Error reference <span className="support-optional">optional</span></span><input name="errorReference" maxLength={100} defaultValue={safeReference} /></label>
          </PlanForm>
        </section>
        <section className="support-requests" aria-labelledby="support-requests-title">
          <h2 id="support-requests-title">Your requests</h2>
          {!tickets.rows.length
            ? <p className="support-empty">No requests yet. Anything you send appears here with its status.</p>
            : (
              <ul>
                {tickets.rows.map(row => (
                  <li key={String(row.id)}>
                    <div>
                      <strong>{String(row.subject)}</strong>
                      <small title={String(row.id)}>Reference {shortReference(row.id)} · {date(row.created_at)}</small>
                    </div>
                    <span className="support-status" data-status={String(row.status)}>{ticketStatusLabel(row.status)}</span>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </main>
  );
}
