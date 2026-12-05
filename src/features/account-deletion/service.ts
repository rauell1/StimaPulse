import { markWorkPending } from "@/lib/jobs/work-signal";
import { markUserErased } from "@/lib/auth/erasure-cache";
import { customerWorkflowsAvailable } from "@/features/customer-success/availability";
import { del } from "@/lib/storage/blob-compat";
import { createHash } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { db, type Database } from "@/db";
import {
  consentReceipts,
  assessmentDrafts,
  uploadedAssets,
  generatedReports,
  proposalVideos,
  waterAssetDocuments,
  platformAuditEvents,
  auditEvents,
  emailSubscribers,
  waitlistEntries,
  accessInvitations,
  planUpgradeRequests,
  planEmailOutbox,
  supportTickets,
  teamInvitations,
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
  const deadline=Date.now()+45_000;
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
      const videos = await database.select({ objectKey: proposalVideos.objectKey }).from(proposalVideos).where(eq(proposalVideos.organizationId, membership.organizationId));
      for (const object of [...assets.map(o=>({...o,table:uploadedAssets})), ...reports.map(o=>({...o,table:generatedReports})), ...waterDocuments.map(o=>({...o,table:waterAssetDocuments})), ...videos.map(o=>({...o,table:proposalVideos}))]) {
        if(Date.now()>deadline) throw new Error("Erasure checkpoint saved; remaining storage will be retried");
        if (object.objectKey) {
          await del(object.objectKey);
          await database.delete(object.table).where(and(eq(object.table.objectKey,object.objectKey),eq(object.table.organizationId,membership.organizationId)));
        }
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

  if (await customerWorkflowsAvailable()) operations.push(
    database.delete(planEmailOutbox).where(sql`payload->>'supportId' IN (SELECT id::text FROM support_tickets WHERE auth_user_id=${authUserId})`),
    database.delete(supportTickets).where(eq(supportTickets.authUserId, authUserId)),
    database.delete(teamInvitations).where(or(eq(teamInvitations.invitedBy, authUserId), eq(teamInvitations.acceptedBy, authUserId), eq(teamInvitations.email, email.toLowerCase()))),
  );
  operations.push(
    database.delete(planEmailOutbox).where(or(eq(planEmailOutbox.recipientUserId, authUserId), eq(planEmailOutbox.recipient, email.toLowerCase()))),
    database.delete(planUpgradeRequests).where(eq(planUpgradeRequests.requestedBy, authUserId)),
    database.delete(accessInvitations).where(eq(accessInvitations.email, email.toLowerCase())),
    database.delete(waitlistEntries).where(eq(waitlistEntries.email, email.toLowerCase())),
    database.delete(assessmentDrafts).where(eq(assessmentDrafts.authUserId, authUserId)),
    database.delete(consentReceipts).where(eq(consentReceipts.authUserId, authUserId)),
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
): Promise<{status:"completed"|"pending"}> {
  await database.execute(sql`INSERT INTO erasure_requests(auth_user_id,email) VALUES (${input.authUserId},${input.email}) ON CONFLICT(auth_user_id) DO NOTHING`);
  await markUserErased(input.authUserId);
  // Interrupted erasures are resumed by the scheduled reconciliation.
  await markWorkPending();
  const attemptId=crypto.randomUUID();
  const claimed=await database.execute(sql`UPDATE erasure_requests SET attempt_id=${attemptId}::uuid,lease_until=now()+interval '5 minutes',attempts=attempts+1
    WHERE auth_user_id=${input.authUserId} AND phase<>'completed' AND attempts<10 AND (lease_until IS NULL OR lease_until<=now()) RETURNING phase`);
  if(!claimed.rows.length) {
    const current=await database.execute(sql`SELECT phase FROM erasure_requests WHERE auth_user_id=${input.authUserId}`);
    return {status:current.rows[0]?.phase==='completed'?'completed':'pending'};
  }
  try {
    // Fence organization work before touching external objects; retained keys permit retries.
    await database.execute(sql`UPDATE organizations o SET deleted_at=COALESCE(deleted_at,now())
      WHERE EXISTS(SELECT 1 FROM organization_members m WHERE m.organization_id=o.id AND m.auth_user_id=${input.authUserId})
      AND NOT EXISTS(SELECT 1 FROM organization_members m WHERE m.organization_id=o.id AND m.auth_user_id<>${input.authUserId})`);
    await database.execute(sql`DELETE FROM neon_auth.session WHERE "userId"=${input.authUserId}`);
    if(claimed.rows[0].phase==='requested') {
      await eraseAppData(database, input.authUserId, input.email);
      await database.execute(sql`UPDATE erasure_requests SET phase='app_erased' WHERE auth_user_id=${input.authUserId} AND attempt_id=${attemptId}::uuid`);
    }
    await eraseNeonAuthUser(database, input.authUserId, input.email);
    await database.execute(sql`UPDATE erasure_requests SET phase='completed',email=NULL,lease_until=NULL,completed_at=now()
      WHERE auth_user_id=${input.authUserId} AND attempt_id=${attemptId}::uuid`);
  } catch(error) {
    await database.execute(sql`UPDATE erasure_requests SET lease_until=NULL WHERE auth_user_id=${input.authUserId} AND attempt_id=${attemptId}::uuid`);
    throw error;
  }

  logger.info("account erasure completed", {
    userHash: createHash("sha256")
      .update(input.authUserId)
      .digest("hex")
      .slice(0, 16),
    erasedAt: new Date().toISOString(),
  });
  return {status:"completed"};
}

export const accountDeletionInternals = { successor };
