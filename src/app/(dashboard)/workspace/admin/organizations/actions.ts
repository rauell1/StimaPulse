"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, auditEvents } from "@/db/schema";

const orgIdSchema = z.string().uuid();
const planSchema = z.object({
  orgId: orgIdSchema,
  planTier: z.enum(["free", "pro", "enterprise"]),
  expiresAt: z.union([z.literal(""), z.string().date()]).nullable(),
});
async function mutateOrganization(orgId: string, values: Partial<typeof organizations.$inferInsert>, action: string) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email) || !session.user.emailVerified) throw new Error("Unauthorized");
  orgIdSchema.parse(orgId);
  const database = db();
  // Neon batch is transactional: never commit a privileged change without its audit event.
  await database.batch([
    database.update(organizations).set(values).where(eq(organizations.id, orgId)),
    database.insert(auditEvents).values({ organizationId: orgId, authUserId: session.user.id,
      action, subjectType: "organization", subjectId: orgId, metadata: values }),
  ]);
  revalidatePath("/workspace/admin/organizations");
}
export async function updatePlanAction(formData: FormData) {
  const input = planSchema.parse(Object.fromEntries(formData));
  await mutateOrganization(input.orgId, { planTier: input.planTier,
    planExpiresAt: input.expiresAt ? new Date(input.expiresAt) : null }, "admin.organization.plan");
}
export async function suspendOrgAction(formData: FormData) {
  await mutateOrganization(orgIdSchema.parse(formData.get("orgId")), { deletedAt: new Date() }, "admin.organization.suspend");
}
export async function reinstateOrgAction(formData: FormData) {
  await mutateOrganization(orgIdSchema.parse(formData.get("orgId")), { deletedAt: null }, "admin.organization.reinstate");
}
