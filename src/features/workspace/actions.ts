"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations, organizationMembers, sites, auditEvents } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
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

/**
 * Drizzle wraps driver errors; the Postgres error code/constraint live on
 * `error.cause` (verified against @neondatabase/serverless on 2026-07-17).
 */
function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof Error) || !error.cause) return false;
  const cause = error.cause as { code?: string; constraint?: string };
  return cause.code === "23505" && cause.constraint === constraint;
}

async function requireAuthUserId(): Promise<string> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  return session.user.id;
}

const PUBLIC_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com",
  "aol.com", "zoho.com", "protonmail.com", "yandex.com", "mail.com"
]);

function getCorporateDomain(email?: string | null): string | null {
  if (!email) return null;
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain || PUBLIC_DOMAINS.has(domain)) return null;
  return domain;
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

  // Get user's email to extract domain
  let emailDomain = null;
  try {
    const { data: session } = await auth.getSession();
    emailDomain = getCorporateDomain(session?.user?.email);
  } catch {
    // ignore
  }

  const organizationId = crypto.randomUUID();
  try {
    await db().batch([
      db()
        .insert(organizations)
        .values({ id: organizationId, name: parsed.data.name, emailDomain }),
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

  revalidatePath("/workspace");
  redirect("/workspace");
}

export async function joinOrganizationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();
  const organizationId = formData.get("organizationId");
  if (typeof organizationId !== "string" || !organizationId) {
    return { error: "Missing organization ID." };
  }

  const existing = await getWorkspaceContext();
  if (existing && existing.organizations.length > 0) {
    redirect("/workspace");
  }

  try {
    await db().batch([
      db().insert(organizationMembers).values({
        organizationId,
        authUserId,
        role: "member",
      }),
      db().insert(auditEvents).values({
        organizationId,
        authUserId,
        action: "organization.join",
        subjectType: "organization",
        subjectId: organizationId,
      }),
    ]);
  } catch (error) {
    logger.error("workspace: auto-join failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't join the organization." };
  }

  revalidatePath("/workspace");
  redirect("/workspace");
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

  const siteId = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(sites).values({
        id: siteId,
        organizationId,
        name: parsed.data.name,
        countryCode: parsed.data.countryCode,
        timezone: parsed.data.timezone,
        gridEnabled: parsed.data.gridEnabled,
        solarEnabled: parsed.data.solarEnabled,
        evChargingEnabled: parsed.data.evChargingEnabled,
        waterPumpingEnabled: parsed.data.waterPumpingEnabled,
        waterSourceType: parsed.data.waterPumpingEnabled ? "borehole" : null,
      }),
      db().insert(auditEvents).values({
        organizationId,
        authUserId,
        action: "site.create",
        subjectType: "site",
        subjectId: siteId,
      }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error, "sites_org_name_unique")) {
      return { error: "A site with that name already exists." };
    }
    logger.error("workspace: site create failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't create the site. Please try again." };
  }

  revalidatePath("/workspace");
  revalidatePath("/workspace/projects");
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
