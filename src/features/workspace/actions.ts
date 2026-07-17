"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations, organizationMembers, sites, auditEvents } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { logger } from "@/lib/observability/logger";
import {
  organizationInputSchema,
  siteInputSchema,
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

export async function createOrganizationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const authUserId = await requireAuthUserId();

  const parsed = organizationInputSchema.safeParse({
    name: formData.get("name"),
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  // One organization per user for now: creating a second via a stale form
  // must not silently multiply orgs.
  const existing = await getWorkspaceContext();
  if (existing?.organization) {
    redirect("/workspace");
  }

  const organizationId = crypto.randomUUID();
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
