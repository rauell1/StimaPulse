import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { PlanForm } from "@/features/billing/plan-form";
import { updateSupportAction } from "@/features/customer-success/actions";
export const dynamic = "force-dynamic";
export default async function AdminSupportPage() {
  const { data } = await auth.getSession(); if (!data?.user?.emailVerified || !isSuperAdmin(data.user.email)) redirect("/workspace");
  if (!await customerWorkflowsAvailable()) return <main><h1>Setup in progress</h1><p>This feature is temporarily unavailable. Contact support@stimapulse.com for help.</p></main>;
  const tickets = await db().execute(sql`SELECT t.*,o.name FROM support_tickets t JOIN organizations o ON o.id=t.organization_id ORDER BY (t.status='resolved'),t.created_at DESC LIMIT 100`);
  return <main className="subscription-page admin-page"><header><h1>Customer support requests</h1><p className="ws-muted">Review requests and update their status. Changes require a recent administrator sign-in.</p></header>{!tickets.rows.length && <p className="ws-card ws-muted">No support requests yet.</p>}{tickets.rows.map(row => <section className="subscription-card" key={String(row.id)}><h2>{String(row.subject)}</h2><p>{String(row.name)} - {String(row.email)}</p><p>Reference: {String(row.id)}{row.error_reference ? `; error: ${row.error_reference}` : ""}</p><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{String(row.message)}</p><PlanForm action={updateSupportAction} label="Save status"><input type="hidden" name="ticketId" value={String(row.id)} /><label>Status<select name="status" defaultValue={String(row.status)}><option value="open">Open</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option></select></label></PlanForm></section>)}</main>;
}
