"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { assertPrivileged, auditPrivilegedFailure } from "@/lib/privileged-access";
import { db } from "@/db";
import { organizations, auditEvents } from "@/db/schema";
import { activatePlan } from "@/lib/billing/service";
import { paymentInput, PlanInputError } from "@/lib/billing/input";
import { schedulePlanNotifications } from "@/lib/billing/notifications";

const orgIdSchema = z.string().uuid();
async function mutateOrganization(orgId: string, values: Partial<typeof organizations.$inferInsert>, action: string) {
  const { data } = await auth.getSession();
  const session = await assertPrivileged(data, action);
  orgIdSchema.parse(orgId);
  const database = db();
  // Neon batch is transactional: never commit a privileged change without its audit event.
  // A failed batch commits neither, so the failure is recorded separately.
  await auditPrivilegedFailure(session, action, () => database.batch([
    database.update(organizations).set(values).where(eq(organizations.id, orgId)),
    database.insert(auditEvents).values({ organizationId: orgId, authUserId: session.user.id,
      action, subjectType: "organization", subjectId: orgId, metadata: values }),
  ]));
  revalidatePath("/workspace/admin/organizations");
}
export async function updatePlanAction(formData: FormData) {
  const { data } = await auth.getSession();
  const session = await assertPrivileged(data, "admin.organization.plan");
  const input = paymentInput(formData);
  if (input.planTier !== "free") throw new PlanInputError("Paid plan activations are retired. All workspace features are free.");
  await auditPrivilegedFailure(session, "admin.organization.plan", () => activatePlan(input, session.user.id));
  revalidatePath("/workspace/admin/organizations");
  revalidatePath("/workspace/subscription");
  schedulePlanNotifications();
}
export async function suspendOrgAction(formData: FormData) {
  await mutateOrganization(orgIdSchema.parse(formData.get("orgId")), { deletedAt: new Date() }, "admin.organization.suspend");
}
export async function reinstateOrgAction(formData: FormData) {
  await mutateOrganization(orgIdSchema.parse(formData.get("orgId")), { deletedAt: null }, "admin.organization.reinstate");
}
