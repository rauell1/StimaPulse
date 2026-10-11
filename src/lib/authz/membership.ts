import { configuredAdminEmails, configuredEnterpriseUserIds } from "@/lib/config/runtime";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { organizationMembers, organizations } from "@/db/schema";
import type { Actor } from "./policy";

/**
 * Resolves the caller's membership in an organization from the database.
 * The auth user id must come from the verified session (auth.getSession()),
 * and the organization id from the addressed resource - never from a
 * client-supplied "my org is X" field.
 *
 * Returns null when the user is not a member: callers must treat that as
 * not-found (404), not forbidden, to avoid confirming the org exists.
 */
export async function resolveActor(
  authUserId: string,
  organizationId: string,
): Promise<Actor | null> {
  const entitledIds = configuredEnterpriseUserIds();
  const adminEmails = configuredAdminEmails(process.env, "");
  const rows = await db()
    .select({ role: organizationMembers.role, planTier: organizations.planTier, planExpiresAt: organizations.planExpiresAt,
      permanentEnterpriseAccess: sql<boolean>`EXISTS (SELECT 1 FROM neon_auth."user" u
        WHERE u.id::text=${authUserId}
          AND u.id::text IN (${entitledIds.length ? sql.join(entitledIds.map(id => sql`${id}`), sql`,`) : sql`NULL`})
          AND lower(u.email) IN (${adminEmails.length ? sql.join(adminEmails.map(email => sql`${email}`), sql`,`) : sql`NULL`})
          AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true')` })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(
      and(
        eq(organizationMembers.authUserId, authUserId),
        eq(organizationMembers.organizationId, organizationId),
        isNull(organizations.deletedAt),
        sql`NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=${authUserId})`,
      ),
    )
    .limit(1);

  const membership = rows[0];
  if (!membership) return null;
  return { authUserId, organizationId, role: membership.role, planTier: membership.planTier, planExpiresAt: membership.planExpiresAt, permanentEnterpriseAccess: membership.permanentEnterpriseAccess === true };
}
