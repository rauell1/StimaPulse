"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { auditEvents, customers, sites } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can, type Action } from "@/lib/authz/policy";
import { isUniqueViolation } from "@/lib/db-errors";
import { logger } from "@/lib/observability/logger";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { firstIssueMessage, type ActionState } from "@/features/workspace/schemas";
import { customerFormValues, customerInputSchema } from "./schemas";
import { CUSTOMERS_NOT_READY, customersReady } from "./availability";

/**
 * Customer mutations. Same shape as the workspace actions: verify session →
 * validate input → resolve membership → check `can()` → write (+ audit
 * event) in one atomic batch.
 */

const DUPLICATE_NAME = "You already have a customer with that name.";

async function authorize(action: Action): Promise<
  | { ok: true; authUserId: string; organizationId: string }
  | { ok: false; error: string }
> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!(await customersReady())) return { ok: false, error: CUSTOMERS_NOT_READY };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { ok: false, error: "Create an organization first." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, action, { organizationId })) {
    return { ok: false, error: "You don't have permission to do that." };
  }
  return { ok: true, authUserId: session.user.id, organizationId };
}

function revalidateCustomerViews() {
  revalidatePath("/workspace");
  // Covers the list and every customer page, including one a project left.
  revalidatePath("/workspace/customers", "layout");
  revalidatePath("/workspace/projects");
}

export async function createCustomerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = customerInputSchema.safeParse(customerFormValues(formData));
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };
  const access = await authorize("customer.create");
  if (!access.ok) return { error: access.error };

  const customerId = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(customers).values({ id: customerId, organizationId: access.organizationId, ...parsed.data }),
      db().insert(auditEvents).values({
        organizationId: access.organizationId,
        authUserId: access.authUserId,
        action: "customer.create",
        subjectType: "customer",
        subjectId: customerId,
      }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error, "customers_org_name_unique")) return { error: DUPLICATE_NAME };
    logger.error("customers: create failed", { reason: error instanceof Error ? error.message : "unknown" });
    return { error: "We couldn't add the customer. Please try again." };
  }

  revalidateCustomerViews();
  // Straight on to their first project: the customer page opens New project.
  redirect(`/workspace/customers/${customerId}?new=1`);
}

export async function updateCustomerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const customerId = formData.get("customerId");
  if (typeof customerId !== "string" || !customerId) return { error: "Missing customer." };
  const parsed = customerInputSchema.safeParse(customerFormValues(formData));
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };
  const access = await authorize("customer.update");
  if (!access.ok) return { error: access.error };

  try {
    const [updated] = await db().batch([
      db().update(customers)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(
          eq(customers.id, customerId),
          eq(customers.organizationId, access.organizationId),
          isNull(customers.deletedAt),
        ))
        .returning({ id: customers.id }),
      db().insert(auditEvents).values({
        organizationId: access.organizationId,
        authUserId: access.authUserId,
        action: "customer.update",
        subjectType: "customer",
        subjectId: customerId,
      }),
    ]);
    if (updated.length === 0) return { error: "That customer was not found." };
  } catch (error) {
    if (isUniqueViolation(error, "customers_org_name_unique")) return { error: DUPLICATE_NAME };
    logger.error("customers: update failed", { reason: error instanceof Error ? error.message : "unknown" });
    return { error: "We couldn't save the customer. Please try again." };
  }

  revalidateCustomerViews();
  return { saved: true };
}

/**
 * Removes a customer. Their projects stay, unassigned, so no planning work
 * is lost with the contact record.
 */
export async function deleteCustomerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const customerId = formData.get("customerId");
  if (typeof customerId !== "string" || !customerId) return { error: "Missing customer." };
  const access = await authorize("customer.delete");
  if (!access.ok) return { error: access.error };

  const now = new Date();
  try {
    await db().batch([
      db().update(sites)
        .set({ customerId: null, updatedAt: now })
        .where(and(eq(sites.customerId, customerId), eq(sites.organizationId, access.organizationId))),
      db().update(customers)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(customers.id, customerId), eq(customers.organizationId, access.organizationId))),
      db().insert(auditEvents).values({
        organizationId: access.organizationId,
        authUserId: access.authUserId,
        action: "customer.delete",
        subjectType: "customer",
        subjectId: customerId,
      }),
    ]);
  } catch (error) {
    logger.error("customers: delete failed", { reason: error instanceof Error ? error.message : "unknown" });
    return { error: "We couldn't remove the customer. Please try again." };
  }

  revalidateCustomerViews();
  redirect("/workspace/customers");
}

/** Moves a project to a customer, or back to the organization's own work. */
export async function setProjectCustomerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const siteId = formData.get("siteId");
  const rawCustomerId = formData.get("customerId");
  if (typeof siteId !== "string" || !siteId) return { error: "Missing project." };
  const customerId = typeof rawCustomerId === "string" && rawCustomerId ? rawCustomerId : null;
  const access = await authorize("site.update");
  if (!access.ok) return { error: access.error };

  if (customerId) {
    const owner = await db().select({ id: customers.id }).from(customers).where(and(
      eq(customers.id, customerId),
      eq(customers.organizationId, access.organizationId),
      isNull(customers.deletedAt),
    )).limit(1);
    if (!owner[0]) return { error: "That customer was not found." };
  }

  const [updated] = await db().batch([
    db().update(sites)
      .set({ customerId, updatedAt: new Date() })
      .where(and(
        eq(sites.id, siteId),
        eq(sites.organizationId, access.organizationId),
        isNull(sites.deletedAt),
      ))
      .returning({ id: sites.id }),
    db().insert(auditEvents).values({
      organizationId: access.organizationId,
      authUserId: access.authUserId,
      action: "site.update",
      subjectType: "site",
      subjectId: siteId,
      metadata: { customerId },
    }),
  ]);
  if (updated.length === 0) return { error: "That project was not found." };

  revalidateCustomerViews();
  return { saved: true };
}
