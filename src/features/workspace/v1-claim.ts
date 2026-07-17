import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { v1IdentityMap, organizationMembers, auditEvents } from "@/db/schema";

/**
 * V1 data claiming (docs/DATA_MIGRATION_PLAN.md §3). Ownership attaches
 * ONLY here: verified Neon Auth email must exactly match a verified V1
 * email; unverified on either side never claims. Imported organizations
 * have no members until this runs, so unclaimed data is invisible.
 */

export interface ClaimableImport {
  v1UserId: string;
  importedOrganizationId: string;
}

export async function findClaimableImport(
  normalizedEmail: string,
): Promise<ClaimableImport | null> {
  const rows = await db()
    .select({
      v1UserId: v1IdentityMap.v1UserId,
      importedOrganizationId: v1IdentityMap.importedOrganizationId,
    })
    .from(v1IdentityMap)
    .where(
      and(
        eq(v1IdentityMap.normalizedEmail, normalizedEmail),
        eq(v1IdentityMap.claimStatus, "unclaimed"),
        eq(v1IdentityMap.v1EmailVerified, true),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** Atomically attach ownership. Caller must have verified the session email. */
export async function executeClaim(
  claim: ClaimableImport,
  authUserId: string,
): Promise<void> {
  const database = db();
  await database.batch([
    database.insert(organizationMembers).values({
      organizationId: claim.importedOrganizationId,
      authUserId,
      role: "owner",
    }),
    database
      .update(v1IdentityMap)
      .set({
        claimStatus: "claimed",
        claimedByAuthUserId: authUserId,
        claimedAt: new Date(),
      })
      .where(
        and(
          eq(v1IdentityMap.v1UserId, claim.v1UserId),
          eq(v1IdentityMap.claimStatus, "unclaimed"),
        ),
      ),
    database.insert(auditEvents).values({
      organizationId: claim.importedOrganizationId,
      authUserId,
      action: "v1.claim",
      subjectType: "organization",
      subjectId: claim.importedOrganizationId,
      metadata: { v1UserId: claim.v1UserId },
    }),
  ]);
}
