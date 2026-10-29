"use server";
import { requireCurrentLegalAcceptance, LegalAcceptanceError } from "@/features/legal/service";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations, organizationMembers, sites, auditEvents, customers } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
import { configuredAdminEmails } from "@/lib/config/runtime";
import { sendEmail } from "@/lib/email/client";
import { renderAdminUserAlert } from "@/lib/email/templates";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { isUniqueViolation } from "@/lib/db-errors";
import { CUSTOMERS_NOT_READY, customersReady } from "@/features/customers/availability";
import {
  organizationInputSchema,
  siteInputSchema,
  siteSystemsInputSchema,
  firstIssueMessage,
  type ActionState,
} from "./schemas";
import { getWorkspaceContext } from "./queries";

/**
 * Workspace mutations. Every action: verify session → validate input →
 * resolve membership → check `can()` → write (+ audit event) atomically.
 * Ids are generated app-side so the multi-insert batch is atomic on the
 * Neon HTTP driver (which has batch-transactions but no interactive ones).
 */

async function requireAuthUserId(): Promise<string> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  return session.user.id;
}

export async function createOrganizationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();

  const parsed = organizationInputSchema.safeParse({
    name: formData.get("name"),
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  // Strictly one organization per user.
  const existing = await getWorkspaceContext();
  if (existing && existing.organizations.length > 0) {
    redirect("/workspace");
  }

  const organizationId = crypto.randomUUID();
  try { await requireCurrentLegalAcceptance(authUserId); }
  catch (error) { return { error: error instanceof LegalAcceptanceError ? error.message : "Legal acceptance could not be checked. Try again later." }; }
  try {
    await db().batch([
      db()
        .insert(organizations)
        .values({ id: organizationId, name: parsed.data.name }),
      db().insert(organizationMembers).values({
        organizationId,
        authUserId,
        role: "owner",
      }),
      db().insert(auditEvents).values({
        organizationId,
        authUserId,
        action: "organization.create",
        subjectType: "organization",
        subjectId: organizationId,
      }),
    ]);
  } catch (error) {
    logger.error("workspace: organization create failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't create the organization. Please try again." };
  }

  const orgName = parsed.data.name;
  try {
    after(async () => {
      try {
        const userResult = await db().execute(sql`SELECT email, to_jsonb(u)->>'name' as name FROM neon_auth."user" u WHERE u.id::text=${authUserId} LIMIT 1`);
        const user = userResult.rows[0] as { email?: string; name?: string } | undefined;
        const admins = configuredAdminEmails();
        const alert = renderAdminUserAlert({
          kind: "organization-created",
          userName: user?.name || "Member",
          userEmail: user?.email || "unknown",
          organizationName: orgName,
          baseUrl: publicAppOrigin(),
        });
        for (const admin of admins) {
          await sendEmail({
            to: admin,
            ...alert,
            idempotencyKey: `admin-new-org/${organizationId}`,
          });
        }
      } catch (err) {
        logger.error("Failed to notify admin of new organization", { error: err instanceof Error ? err.message : String(err) });
      }
    });
  } catch {
    // If called outside request scope, do not block organization creation
  }

  revalidatePath("/workspace");
  redirect("/workspace");
}

export async function joinOrganizationAction(
  _previous: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireAuthUserId();
  void _previous;
  void _formData;
  // A shared email domain never proves authorization to access an organization.
  // Retain a deny-only action for stale clients. No workspace invitation flow
  // exists, so the message must not imply one can be requested.
  return { error: "Joining an existing workspace is not available. Each account uses its own workspace." };
}

/**
 * Works out which customer a new project belongs to from the form: none,
 * an existing customer of this organization, or a new one typed by name
 * (reusing a customer that already has that name).
 */
async function resolveProjectCustomer(
  organizationId: string,
  formData: FormData,
): Promise<{ customerId: string | null; create?: string } | { error: string }> {
  const choice = formData.get("customerId");
  if (typeof choice !== "string" || choice === "") return { customerId: null };
  if (!(await customersReady())) return { error: CUSTOMERS_NOT_READY };
  if (choice === "new") {
    const raw = formData.get("newCustomerName");
    const name = typeof raw === "string" ? raw.trim() : "";
    if (!name) return { error: "Enter the new customer's name." };
    if (name.length > 200) return { error: "Customer name is too long." };
    const existing = await db().select({ id: customers.id }).from(customers).where(and(
      eq(customers.organizationId, organizationId),
      isNull(customers.deletedAt),
      sql`lower(${customers.name}) = lower(${name})`,
    )).limit(1);
    return existing[0] ? { customerId: existing[0].id } : { customerId: crypto.randomUUID(), create: name };
  }
  const existing = await db().select({ id: customers.id }).from(customers).where(and(
    eq(customers.id, choice),
    eq(customers.organizationId, organizationId),
    isNull(customers.deletedAt),
  )).limit(1);
  return existing[0] ? { customerId: existing[0].id } : { error: "That customer was not found." };
}

export async function createSiteAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();

  const parsed = siteInputSchema.safeParse({
    name: formData.get("name"),
    countryCode: formData.get("countryCode"),
    timezone: formData.get("timezone"),
    gridEnabled: formData.get("gridEnabled") === "on",
    solarEnabled: formData.get("solarEnabled") === "on",
    evChargingEnabled: formData.get("evChargingEnabled") === "on",
    waterPumpingEnabled: formData.get("waterPumpingEnabled") === "on",
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };

  const actor = await resolveActor(authUserId, organizationId);
  if (!actor || !can(actor, "site.create", { organizationId })) {
    return { error: "You don't have permission to create sites." };
  }

  const customer = await resolveProjectCustomer(organizationId, formData);
  if ("error" in customer) return { error: customer.error };
  if (customer.create && !can(actor, "customer.create", { organizationId })) {
    return { error: "You don't have permission to add customers." };
  }

  const siteId = crypto.randomUUID();
  const insertSite = db().insert(sites).values({
    id: siteId,
    organizationId,
    // Omitted when null so the insert also works before the customers migration.
    ...(customer.customerId ? { customerId: customer.customerId } : {}),
    name: parsed.data.name,
    countryCode: parsed.data.countryCode,
    timezone: parsed.data.timezone,
    gridEnabled: parsed.data.gridEnabled,
    solarEnabled: parsed.data.solarEnabled,
    evChargingEnabled: parsed.data.evChargingEnabled,
    waterPumpingEnabled: parsed.data.waterPumpingEnabled,
    waterSourceType: parsed.data.waterPumpingEnabled ? "borehole" : null,
  });
  const auditSite = db().insert(auditEvents).values({
    organizationId,
    authUserId,
    action: "site.create",
    subjectType: "site",
    subjectId: siteId,
  });
  try {
    if (customer.create && customer.customerId) {
      // The customer row goes first so the project's reference to it holds.
      await db().batch([
        db().insert(customers).values({ id: customer.customerId, organizationId, name: customer.create }),
        db().insert(auditEvents).values({
          organizationId,
          authUserId,
          action: "customer.create",
          subjectType: "customer",
          subjectId: customer.customerId,
        }),
        insertSite,
        auditSite,
      ]);
    } else {
      await db().batch([insertSite, auditSite]);
    }
  } catch (error) {
    if (isUniqueViolation(error, "sites_org_name_unique")) {
      return { error: "A project with that name already exists." };
    }
    if (isUniqueViolation(error, "customers_org_name_unique")) {
      return { error: "That customer was just added by someone else. Choose them from the list." };
    }
    logger.error("workspace: site create failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't create the site. Please try again." };
  }

  revalidatePath("/workspace");
  revalidatePath("/workspace/projects");
  revalidatePath("/workspace/customers", "layout");
  // Take the user straight to their chosen design pathway for the new project.
  const rawPathway = formData.get("pathway")?.toString();
  const pathway = rawPathway === "studio" || rawPathway === "quick-sizing" ? rawPathway : "plan";
  const { gridEnabled, solarEnabled, evChargingEnabled, waterPumpingEnabled } = parsed.data;

  if (pathway === "studio" && (solarEnabled || gridEnabled)) {
    redirect(`/workspace/studio?site=${encodeURIComponent(siteId)}`);
  }
  if (pathway === "quick-sizing" && (solarEnabled || gridEnabled)) {
    redirect(`/workspace/quick-sizing?site=${encodeURIComponent(siteId)}`);
  }
  if (gridEnabled || solarEnabled || evChargingEnabled) {
    redirect(`/workspace/plan?site=${encodeURIComponent(siteId)}`);
  }
  if (waterPumpingEnabled) {
    redirect(`/workspace/water?site=${encodeURIComponent(siteId)}`);
  }
  redirect("/workspace/projects");
}

export async function updateSiteSystemsAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();
  const parsed = siteSystemsInputSchema.safeParse({
    siteId: formData.get("siteId"),
    gridEnabled: formData.get("gridEnabled") === "on",
    solarEnabled: formData.get("solarEnabled") === "on",
    evChargingEnabled: formData.get("evChargingEnabled") === "on",
    waterPumpingEnabled: formData.get("waterPumpingEnabled") === "on",
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };
  const actor = await resolveActor(authUserId, organizationId);
  if (!actor || !can(actor, "site.update", { organizationId })) {
    return { error: "You don't have permission to update sites." };
  }

  const existing = await db().select({ id: sites.id }).from(sites).where(and(
    eq(sites.id, parsed.data.siteId),
    eq(sites.organizationId, organizationId),
    isNull(sites.deletedAt),
  )).limit(1);
  if (!existing[0]) return { error: "That site was not found." };

  await db().batch([
    db().update(sites).set({
      gridEnabled: parsed.data.gridEnabled,
      solarEnabled: parsed.data.solarEnabled,
      evChargingEnabled: parsed.data.evChargingEnabled,
      waterPumpingEnabled: parsed.data.waterPumpingEnabled,
      waterSourceType: parsed.data.waterPumpingEnabled ? "borehole" : null,
      updatedAt: new Date(),
    }).where(and(
      eq(sites.id, parsed.data.siteId),
      eq(sites.organizationId, organizationId),
    )),
    db().insert(auditEvents).values({
      organizationId,
      authUserId,
      action: "site.update",
      subjectType: "site",
      subjectId: parsed.data.siteId,
      metadata: {
        gridEnabled: parsed.data.gridEnabled,
        solarEnabled: parsed.data.solarEnabled,
        evChargingEnabled: parsed.data.evChargingEnabled,
        waterPumpingEnabled: parsed.data.waterPumpingEnabled,
      },
    }),
  ]);

  revalidatePath("/workspace/projects");
  revalidatePath("/workspace/plan");
  revalidatePath("/workspace/water");
  return {};
}

export async function deleteSiteAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();
  const siteId = formData.get("siteId");
  if (typeof siteId !== "string" || !siteId) {
    return { error: "Missing site ID." };
  }

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };

  const actor = await resolveActor(authUserId, organizationId);
  if (!actor || !can(actor, "site.delete", { organizationId })) {
    return { error: "You don't have permission to delete projects." };
  }

  try {
    await db().batch([
      db().update(sites).set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      }).where(and(
        eq(sites.id, siteId),
        eq(sites.organizationId, organizationId),
      )),
      db().insert(auditEvents).values({
        organizationId,
        authUserId,
        action: "site.delete",
        subjectType: "site",
        subjectId: siteId,
      }),
    ]);
  } catch (error) {
    logger.error("workspace: site delete failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't delete the project. Please try again." };
  }

  revalidatePath("/workspace/projects");
  revalidatePath("/workspace/plan");
  return {};
}

export async function submitMarketFeedbackAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;

  const data = {
    countryCode: formData.get("countryCode"),
    baseTariff: formData.get("baseTariff"),
    netMetering: formData.get("netMetering"),
    notes: formData.get("notes"),
  };

  logger.info("market feedback submitted", {
    organizationId,
    authUserId,
    data,
  });

  return { error: "" }; // success, no error message
}
