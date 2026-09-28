import { del } from "@vercel/blob";
import { createHash } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { db, type Database } from "@/db";
import {
  uploadedAssets,
  generatedReports,
  waterAssetDocuments,
  platformAuditEvents,
  auditEvents,
  emailSubscribers,
  organizationMembers,
  organizations,
  type OrganizationRole,
} from "@/db/schema";
import { logger } from "@/lib/observability/logger";

interface Member {
  authUserId: string;
  role: OrganizationRole;
  createdAt: Date;
}

function successor(members: Member[]): Member | null {
  const ordered = [...members].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  return (
    ordered.find((member) => member.role === "admin") ??
    ordered.find((member) => member.role === "member") ??
    null
  );
}

async function eraseAppData(
  database: Database,
  authUserId: string,
  email: string,
): Promise<void> {
  const memberships = await database
    .select({
      organizationId: organizationMembers.organizationId,
      role: organizationMembers.role,
    })
    .from(organizationMembers)
    .where(eq(organizationMembers.authUserId, authUserId));

  const operations: unknown[] = [];
  for (const membership of memberships) {
    const members = await database
      .select({
        authUserId: organizationMembers.authUserId,
        role: organizationMembers.role,
        createdAt: organizationMembers.createdAt,
      })
      .from(organizationMembers)
      .where(eq(organizationMembers.organizationId, membership.organizationId))
      .orderBy(asc(organizationMembers.createdAt));
    const remaining = members.filter(
      (member) => member.authUserId !== authUserId,
    );

    if (remaining.length === 0) {
      // Delete external objects before cascades erase the keys needed for retry.
      const assets = await database.select({ objectKey: uploadedAssets.objectKey }).from(uploadedAssets).where(eq(uploadedAssets.organizationId, membership.organizationId));
      const reports = await database.select({ objectKey: generatedReports.objectKey }).from(generatedReports).where(eq(generatedReports.organizationId, membership.organizationId));
      const waterDocuments = await database.select({ objectKey: waterAssetDocuments.objectKey }).from(waterAssetDocuments).where(eq(waterAssetDocuments.organizationId, membership.organizationId));
      for (const object of [...assets, ...reports, ...waterDocuments]) {
        if (object.objectKey) await del(object.objectKey);
      }
      operations.push(
        database
          .delete(organizations)
          .where(eq(organizations.id, membership.organizationId)),
      );
      continue;
    }

    const hasOtherOwner = remaining.some((member) => member.role === "owner");
    if (membership.role === "owner" && !hasOtherOwner) {
      const nextOwner = successor(remaining);
      if (!nextOwner) throw new Error("No eligible owner successor exists.");
      operations.push(
        database
          .update(organizationMembers)
          .set({ role: "owner" })
          .where(
            and(
              eq(organizationMembers.organizationId, membership.organizationId),
              eq(organizationMembers.authUserId, nextOwner.authUserId),
            ),
          ),
      );
    }
    operations.push(
      database
        .delete(organizationMembers)
        .where(
          and(
            eq(organizationMembers.organizationId, membership.organizationId),
            eq(organizationMembers.authUserId, authUserId),
          ),
        ),
    );
  }

  operations.push(
    database.delete(platformAuditEvents).where(eq(platformAuditEvents.authUserId, authUserId)),
    database
      .delete(emailSubscribers)
      .where(
        or(
          eq(emailSubscribers.email, email.toLowerCase()),
          eq(emailSubscribers.authUserId, authUserId),
        ),
      ),
    database
      .delete(auditEvents)
      .where(eq(auditEvents.authUserId, authUserId)),
  );
  await database.batch(
    operations as unknown as Parameters<Database["batch"]>[0],
  );
}

async function eraseNeonAuthUser(
  database: Database,
  authUserId: string,
  email: string,
): Promise<void> {
  await database.batch([
    database.execute(sql`delete from neon_auth.member where "userId" = ${authUserId}`),
    database.execute(sql`delete from neon_auth.session where "userId" = ${authUserId}`),
    database.execute(sql`delete from neon_auth.account where "userId" = ${authUserId}`),
    database.execute(sql`delete from neon_auth.verification where identifier in (${email}, ${authUserId})`),
    database.execute(sql`delete from neon_auth."user" where id = ${authUserId}`),
  ]);
}

export async function deleteAccount(
  input: { authUserId: string; email: string },
  database: Database = db(),
): Promise<void> {
  await eraseAppData(database, input.authUserId, input.email);
  await eraseNeonAuthUser(database, input.authUserId, input.email);
  logger.info("account erasure completed", {
    userHash: createHash("sha256")
      .update(input.authUserId)
      .digest("hex")
      .slice(0, 16),
    erasedAt: new Date().toISOString(),
  });
}

export const accountDeletionInternals = { successor };
