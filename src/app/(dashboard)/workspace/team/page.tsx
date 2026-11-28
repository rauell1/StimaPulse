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
  const initials = (email: string) => (email.split("@")[0].match(/[a-z0-9]+/gi) ?? ["?"]).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return <main className="subscription-page team-page"><header className="ws-header"><h1>Your team</h1><p className="ws-muted">Invite colleagues and manage access to {org.name}. Every feature is free for the whole workspace.</p></header>
    <section className="team-section team-invite" aria-labelledby="team-invite-title"><h2 id="team-invite-title">Invite a teammate</h2><p className="ws-muted">Teammates need a verified StimaPulse account. They can <Link href="/auth/register">create one for free</Link> first.</p>
      <PlanForm action={inviteTeamAction} label="Send invitation"><label>Email<input name="email" type="email" required maxLength={254} placeholder="name@company.com" /></label><label>Role<select name="role" defaultValue="member">{owner && <option value="admin">Administrator</option>}<option value="member">Member</option><option value="viewer">Viewer</option></select></label></PlanForm>
      <p className="team-roles">Members can assess and edit projects. Viewers can read saved work. Administrators also manage teammates and workspace settings. Only owners can manage owners or administrators.</p></section>
    <section className="team-section" aria-labelledby="team-members-title"><h2 id="team-members-title">Members <span className="team-count">{members.rows.length}</span></h2>
      <ul className="team-list">{members.rows.map(row => { const email = String(row.email ?? "Former account"); const self = row.auth_user_id === context.authUserId; const editable = !self && (owner || ["member","viewer"].includes(String(row.role))); return <li key={String(row.auth_user_id)} className="team-row">
        <span className="team-avatar" aria-hidden="true">{initials(email)}</span>
        <span className="team-who"><strong>{email}</strong><small>{self ? `${roleLabel(row.role)} · Your account` : editable ? "Change their role or remove access" : `${roleLabel(row.role)} · Only an owner can change this account`}</small></span>
        {editable ? <div className="team-role-form"><PlanForm action={changeTeamAction} label="Update" variant="secondary"><input type="hidden" name="userId" value={String(row.auth_user_id)} /><label><span className="visually-hidden">Role for {email}</span><select name="role" defaultValue={String(row.role)}>{owner && <><option value="owner">Owner</option><option value="admin">Administrator</option></>}<option value="member">Member</option><option value="viewer">Viewer</option><option value="remove">Remove access</option></select></label></PlanForm></div> : <span className="team-role-badge">{roleLabel(row.role)}</span>}
      </li>; })}</ul></section>
    <section className="team-section" aria-labelledby="team-invites-title"><h2 id="team-invites-title">Invitations <span className="team-count">{invites.rows.length}</span></h2>{!invites.rows.length ? <p className="ws-muted team-empty">No invitations yet. Invite a teammate above.</p> : <ul className="team-list">{invites.rows.map(row => <li className="team-row" key={String(row.id)}>
        <span className="team-avatar team-avatar-pending" aria-hidden="true">{initials(String(row.email))}</span>
        <span className="team-who"><strong>{String(row.email)}</strong><small>{roleLabel(row.role)} · {invitationStatusLabel(row.status, row.expires_at)} · {row.sent_at ? "Email sent" : "Email sending not confirmed"}</small></span>
        {row.status === "pending" && (owner || row.role !== "admin") && <div className="team-invite-actions"><PlanForm action={resendTeamAction} label="Resend" variant="secondary"><input type="hidden" name="invitationId" value={String(row.id)} /></PlanForm><div className="team-revoke"><PlanForm action={revokeTeamAction} label="Revoke" variant="secondary" confirmMessage={`Revoke the invitation for ${String(row.email)}?`}><input type="hidden" name="invitationId" value={String(row.id)} /></PlanForm></div></div>}
      </li>)}</ul>}</section>
  </main>;
}
