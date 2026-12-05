import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { markPlanNotificationsPending } from "@/lib/billing/work-signal";
import { db } from "@/db";
import { sendEmail } from "@/lib/email/client";
import { renderTeamInvitation } from "@/lib/email/templates";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { usageReservationQuery } from "@/lib/security/reservations";

const SUPPORT_ADMIN_RECIPIENTS = ["info@rauell.systems", "royokola3@gmail.com"] as const;
export class CustomerInputError extends Error {}
export const inviteRole = z.enum(["admin", "member", "viewer"]);
export const supportInput = z.object({ subject: z.string().trim().min(3).max(160), message: z.string().trim().min(10).max(4000), errorReference: z.string().trim().regex(/^[a-zA-Z0-9_-]{0,100}$/).default("") });
export function tokenHash(token: string) { return /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null; }
const uuid = (value: string) => z.uuid().parse(value);

// Every mutation re-checks current membership and verified identity. All team
// mutations lock the organization first, then read permissions in a fresh
// transaction statement so concurrent owner changes cannot use a stale snapshot.
const guard = (userId: string, organizationId: string, managers = false) => sql`EXISTS (
  SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id
  JOIN neon_auth."user" u ON u.id::text=m.auth_user_id
  WHERE m.organization_id=${organizationId}::uuid AND m.auth_user_id=${userId} AND o.deleted_at IS NULL
    AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
    AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=m.auth_user_id)
    ${managers ? sql`AND m.role IN ('owner','admin')` : sql``})`;
async function locked(organizationId: string, query: SQL, quota?: SQL) {
  const database = db();
  const lock = database.execute(sql`SELECT id FROM organizations WHERE id=${organizationId}::uuid FOR UPDATE`);
  const results = quota
    ? await database.batch([lock, database.execute(quota), database.execute(query)])
    : await database.batch([lock, database.execute(query)]);
  return results[results.length - 1];
}

export async function inviteTeammate(userId: string, organizationId: string, rawEmail: unknown, rawRole: unknown, replaces?: string) {
  uuid(organizationId); if (replaces) uuid(replaces);
  const email = z.string().trim().pipe(z.email()).parse(rawEmail).toLowerCase();
  const role = inviteRole.parse(rawRole);
  const id = crypto.randomUUID(); const token = randomBytes(32).toString("hex");
  const result = await locked(organizationId, sql`WITH eligible AS (
    SELECT o.id
    FROM organizations o WHERE o.id=${organizationId}::uuid AND ${guard(userId, organizationId, true)}
      AND (${role}::text<>'admin' OR EXISTS (SELECT 1 FROM organization_members m WHERE m.organization_id=o.id AND m.auth_user_id=${userId} AND m.role='owner'))
      AND EXISTS (SELECT 1 FROM neon_auth."user" u WHERE lower(u.email)=${email}
        AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
        AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text))
      AND NOT EXISTS (SELECT 1 FROM organization_members m JOIN neon_auth."user" u ON u.id::text=m.auth_user_id WHERE m.organization_id=o.id AND lower(u.email)=${email})
      AND (SELECT count(*) FROM organization_members m WHERE m.organization_id=o.id)<100
      AND (${replaces ?? null}::uuid IS NULL OR EXISTS (SELECT 1 FROM team_invitations old
        WHERE old.id=${replaces ?? null}::uuid AND old.organization_id=o.id AND old.status='pending'
          AND old.email=${email} AND old.role=${role}::text))
  ), revoked AS (
    UPDATE team_invitations SET status='revoked' WHERE id=${replaces ?? null}::uuid
      AND organization_id=${organizationId}::uuid AND status='pending' AND EXISTS (SELECT 1 FROM eligible)
    RETURNING id,organization_id
  ), invitation AS (
    INSERT INTO team_invitations (id,organization_id,email,role,token_hash,invited_by,expires_at)
    SELECT ${id}::uuid,e.id,${email},${role}::text,${tokenHash(token)},${userId},now()+interval '7 days'
    FROM eligible e WHERE ${replaces ?? null}::uuid IS NULL OR EXISTS (SELECT 1 FROM revoked)
    RETURNING *
  ), revoke_audit AS (INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id)
    SELECT organization_id,${userId},'team.invite.revoke','team_invitation',id FROM revoked),
  audit AS (INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id,metadata)
    SELECT organization_id,${userId},'team.invite','team_invitation',id,jsonb_build_object('role',role) FROM invitation)
  SELECT i.id,o.name FROM invitation i JOIN organizations o ON o.id=i.organization_id`, usageReservationQuery(organizationId, id, `team-invite:${userId}`, 1, 50));
  if (!result.rows[0]) throw new CustomerInputError("An owner or administrator can invite an existing verified StimaPulse account that is not already a teammate. Only owners can invite administrators.");
  try {
    const message = renderTeamInvitation({ organizationName: String(result.rows[0].name), role, url: `${publicAppOrigin()}/team-invitation#${token}` });
    const sent = await sendEmail({ to: email, ...message, idempotencyKey: `team-invite/${id}` });
    if (sent.status !== "sent") throw new Error("delivery_unavailable");
    await db().execute(sql`UPDATE team_invitations SET sent_at=now() WHERE id=${id}::uuid`);
  } catch {
    // A provider receipt may be uncertain. Keep the valid invitation visible;
    // resending revokes it before issuing a different token.
    throw new CustomerInputError("The invitation is saved, but delivery could not be confirmed. Check its status and use Resend.");
  }
  return id;
}
export async function revokeTeamInvite(userId: string, organizationId: string, invitationId: string) {
  uuid(organizationId); uuid(invitationId);
  const result = await locked(organizationId, sql`WITH revoked AS (
    UPDATE team_invitations SET status='revoked' WHERE id=${invitationId}::uuid AND organization_id=${organizationId}::uuid
      AND status='pending' AND ${guard(userId, organizationId, true)}
      AND (role<>'admin' OR EXISTS (SELECT 1 FROM organization_members m WHERE m.organization_id=${organizationId}::uuid AND m.auth_user_id=${userId} AND m.role='owner')) RETURNING id,organization_id
  ), audit AS (INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id)
    SELECT organization_id,${userId},'team.invite.revoke','team_invitation',id FROM revoked)
  SELECT id FROM revoked`);
  if (!result.rows.length) throw new CustomerInputError("This invitation is unavailable or your access changed.");
}
/** Replacing and revoking share the quota/audit transaction; invalid replacements preserve the old link. */
export async function resendTeamInvite(userId: string, organizationId: string, invitationId: string) {
  uuid(organizationId); uuid(invitationId);
  const found=await db().execute(sql`SELECT email,role FROM team_invitations WHERE id=${invitationId}::uuid
    AND organization_id=${organizationId}::uuid AND status='pending' AND ${guard(userId,organizationId,true)}`);
  const previous=found.rows[0]; if(!previous) throw new CustomerInputError("This invitation is unavailable or your access changed.");
  return inviteTeammate(userId,organizationId,previous.email,previous.role,invitationId);
}
export async function acceptTeamInvite(userId: string, rawToken: string) {
  const hash = tokenHash(rawToken); if (!hash) throw new CustomerInputError("This invitation is invalid.");
  const found = await db().execute(sql`SELECT organization_id FROM team_invitations WHERE token_hash=${hash} AND status='pending' AND expires_at>now()`);
  const organizationId = found.rows[0]?.organization_id as string | undefined;
  if (!organizationId) throw new CustomerInputError("This invitation has expired, was revoked or has already been used.");
  const result = await locked(organizationId, sql`WITH accepted AS (
    UPDATE team_invitations i SET status='accepted',accepted_by=${userId}
    WHERE token_hash=${hash} AND status='pending' AND expires_at>now()
      AND EXISTS (SELECT 1 FROM organizations o WHERE o.id=i.organization_id AND o.deleted_at IS NULL)
      AND EXISTS (SELECT 1 FROM neon_auth."user" u WHERE u.id::text=${userId} AND lower(u.email)=i.email
        AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
        AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=u.id::text))
      AND EXISTS (SELECT 1 FROM organization_members m JOIN neon_auth."user" inviter ON inviter.id::text=m.auth_user_id WHERE m.organization_id=i.organization_id AND m.auth_user_id=i.invited_by
        AND coalesce(to_jsonb(inviter)->>'emailVerified',to_jsonb(inviter)->>'email_verified')='true'
        AND (m.role='owner' OR (m.role='admin' AND i.role IN ('member','viewer')))
        AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=m.auth_user_id))
      AND (SELECT count(*) FROM organization_members m WHERE m.organization_id=i.organization_id)<100
    RETURNING *
  ), membership AS (INSERT INTO organization_members (organization_id,auth_user_id,role)
    SELECT organization_id,${userId},role FROM accepted ON CONFLICT DO NOTHING RETURNING organization_id),
  audit AS (INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,subject_id)
    SELECT organization_id,${userId},'team.invite.accept','team_invitation',id FROM accepted)
  SELECT organization_id FROM accepted`);
  if (!result.rows.length) throw new CustomerInputError("Sign in with the verified email this invitation was sent to. The invitation and its sender must still have access.");
  return organizationId;
}
export async function changeTeammate(userId: string, organizationId: string, targetId: string, rawRole: unknown) {
  uuid(organizationId); z.string().min(1).max(200).parse(targetId);
  const role = z.enum(["owner", "admin", "member", "viewer", "remove"]).parse(rawRole);
  if (targetId === userId) throw new CustomerInputError("Ask another owner to change your access.");
  const authorized = sql`${guard(userId, organizationId, true)} AND EXISTS (SELECT 1 FROM organization_members actor
    WHERE actor.organization_id=${organizationId}::uuid AND actor.auth_user_id=${userId}
      AND (actor.role='owner' OR (actor.role='admin' AND target.role IN ('member','viewer') AND ${role}::text IN ('member','viewer','remove'))))
    AND (target.role<>'owner' OR ${role}::text='owner' OR (SELECT count(*) FROM organization_members owners WHERE owners.organization_id=${organizationId}::uuid AND owners.role='owner')>1)`;
  const mutation = role === "remove"
    ? sql`DELETE FROM organization_members target WHERE organization_id=${organizationId}::uuid AND auth_user_id=${targetId} AND ${authorized} RETURNING organization_id`
    : sql`UPDATE organization_members target SET role=${role}::text WHERE organization_id=${organizationId}::uuid AND auth_user_id=${targetId} AND ${authorized} RETURNING organization_id`;
  const result = await locked(organizationId, sql`WITH changed AS (${mutation}), audit AS (
    INSERT INTO audit_events (organization_id,auth_user_id,action,subject_type,metadata)
    SELECT organization_id,${userId},'team.access.change','organization_member',jsonb_build_object('userId',${targetId}::text,'role',${role}::text) FROM changed)
    SELECT organization_id FROM changed`);
  if (!result.rows.length) throw new CustomerInputError("You cannot make this change. Preserve an owner and ask an owner to manage administrators.");
}
export async function createSupportTicket(userId: string, organizationId: string, raw: unknown) {
  uuid(organizationId); const input = supportInput.parse(raw); const id = crypto.randomUUID();
  const result = await locked(organizationId, sql`WITH ticket AS (
    INSERT INTO support_tickets (id,organization_id,auth_user_id,email,subject,message,error_reference)
    SELECT ${id}::uuid,${organizationId}::uuid,u.id::text,lower(u.email),${input.subject},${input.message},${input.errorReference || null}
    FROM neon_auth."user" u WHERE u.id::text=${userId} AND ${guard(userId, organizationId)} RETURNING *
  ), notices AS (INSERT INTO plan_email_outbox (organization_id,event_id,recipient,recipient_user_id,kind,payload)
    SELECT t.organization_id,t.id,t.email,t.auth_user_id,'support-confirmed',jsonb_build_object('organizationName',o.name,'plan','free','supportId',t.id,'subject',t.subject)
    FROM ticket t JOIN organizations o ON o.id=t.organization_id
    UNION ALL
    SELECT t.organization_id,t.id,r.email,NULL,'support-request',jsonb_build_object('organizationName',o.name,'plan','free','supportId',t.id,'subject',t.subject)
    FROM ticket t JOIN organizations o ON o.id=t.organization_id CROSS JOIN (VALUES (${SUPPORT_ADMIN_RECIPIENTS[0]}),(${SUPPORT_ADMIN_RECIPIENTS[1]})) r(email)
    ON CONFLICT (event_id,recipient) DO NOTHING)
  SELECT id FROM ticket`, usageReservationQuery(organizationId, id, `support:${userId}`, 1, 5));
  if (!result.rows.length) throw new CustomerInputError("Sign in with a verified account in an active organization.");
  await markPlanNotificationsPending();
  return id;
}
