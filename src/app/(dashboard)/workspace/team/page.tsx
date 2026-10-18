import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { PlanForm } from "@/features/billing/plan-form";
import { inviteTeamAction, revokeTeamAction, resendTeamAction, changeTeamAction } from "@/features/customer-success/actions";
import { invitationStatusLabel, roleLabel } from "@/features/customer-success/labels";
export const dynamic = "force-dynamic";
export default async function TeamPage() {
  const context = await getWorkspaceContext(); const org = context?.organization;
  if (!org || (org.role !== "owner" && org.role !== "admin")) redirect("/workspace");
  if (!await customerWorkflowsAvailable()) return <main><h1>Setup in progress</h1><p>This feature is temporarily unavailable. Contact support@stimapulse.com for help.</p></main>;
  const [members, invites] = await Promise.all([
    db().execute(sql`SELECT m.auth_user_id,m.role,u.email FROM organization_members m LEFT JOIN neon_auth."user" u ON u.id::text=m.auth_user_id WHERE m.organization_id=${org.id}::uuid ORDER BY (m.role='owner') DESC,m.created_at`),
    db().execute(sql`SELECT id,email,role,status,expires_at,sent_at FROM team_invitations WHERE organization_id=${org.id}::uuid ORDER BY created_at DESC LIMIT 100`),
  ]);
  const owner = org.role === "owner";
  return <main className="subscription-page"><header className="ws-header"><p className="eyebrow"><span /> Settings</p><h1>Your team</h1><p className="ws-muted">Invite colleagues and manage access to {org.name}. Plans and calculation allowances belong to the workspace.</p></header>
    <section className="subscription-card"><h2>Invite a teammate</h2><p>Teammates need an existing verified StimaPulse account. For a new account, <Link href="/workspace/support">request a private invitation from support</Link>. No public registration is needed.</p>
      <PlanForm action={inviteTeamAction} label="Send invitation"><label>Email<input name="email" type="email" required maxLength={254} /></label><label>Role<select name="role" defaultValue="member">{owner && <option value="admin">Administrator</option>}<option value="member">Member</option><option value="viewer">Viewer</option></select></label></PlanForm>
      <p className="ws-muted">Members can assess and edit projects. Viewers can read saved work. Administrators also manage teammates and workspace settings. Only owners can manage owners or administrators.</p></section>
    <section><h2>Members</h2><div className="subscription-table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Access</th></tr></thead><tbody>{members.rows.map(row => <tr key={String(row.auth_user_id)}><td>{String(row.email ?? "Former account")}</td><td>{roleLabel(row.role)}</td><td>{row.auth_user_id === context.authUserId ? "Your account" : owner || ["member","viewer"].includes(String(row.role)) ? <PlanForm action={changeTeamAction} label="Update access"><input type="hidden" name="userId" value={String(row.auth_user_id)} /><label>Role<select name="role" defaultValue={String(row.role)}>{owner && <><option value="owner">Owner</option><option value="admin">Administrator</option></>}<option value="member">Member</option><option value="viewer">Viewer</option><option value="remove">Remove access</option></select></label></PlanForm> : "Owner manages this account"}</td></tr>)}</tbody></table></div></section>
    <section><h2>Invitations</h2>{!invites.rows.length && <div className="subscription-card"><p className="ws-muted">No invitations yet. Invite a teammate above.</p></div>}{invites.rows.map(row => <article className="subscription-card" key={String(row.id)}><p><strong>{String(row.email)}</strong></p><p>{roleLabel(row.role)}, {invitationStatusLabel(row.status, row.expires_at)}</p><p className="ws-muted">{row.sent_at ? "Email sent" : "Email sending not confirmed"}</p>{row.status === "pending" && (owner || row.role !== "admin") && <div className="scenario-toolbar"><PlanForm action={resendTeamAction} label="Resend"><input type="hidden" name="invitationId" value={String(row.id)} /></PlanForm><PlanForm action={revokeTeamAction} label="Revoke"><input type="hidden" name="invitationId" value={String(row.id)} /></PlanForm></div>}</article>)}</section>
  </main>;
}
