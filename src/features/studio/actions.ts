"use server";

import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, customers, sites } from "@/db/schema";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { isUniqueViolation } from "@/lib/db-errors";
import { logger } from "@/lib/observability/logger";
import { marketFor, planDraftSchema } from "@/features/workspace/plan-draft";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { saveScenarioAction } from "@/features/workspace/scenario-actions";
import { firstIssueMessage } from "@/features/workspace/schemas";
import { customersReady } from "@/features/customers/availability";

/** The first assessment a Studio design is saved as. */
const STUDIO_ASSESSMENT_NAME = "Design studio option";

const studioProjectSchema = z.object({
  projectName: z.string().trim().min(1, "Name the project first.").max(200, "Use a shorter project name."),
  draft: planDraftSchema,
  /** The customer the design was started for (from their customer page). */
  customerId: z.uuid().optional(),
});

export type StudioSaveState = { error?: string; nameError?: string };

/**
 * Saves a Studio design to the organization in one step: a new project
 * (site) plus its first versioned assessment, through the same
 * `saveScenarioAction` the full assessment uses, so the stored result is
 * computed on the server from the validated draft. On success the user lands
 * on the project page, where the final calculation (with confirmed tariff
 * evidence) and the proposal are one click away. If the assessment cannot be
 * saved, the just-created project is removed so nothing half-saved remains.
 */
export async function saveStudioProjectAction(input: unknown): Promise<StudioSaveState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const parsed = studioProjectSchema.safeParse(input);
  if (!parsed.success) {
    const nameIssue = parsed.error.issues.find(issue => issue.path[0] === "projectName");
    return nameIssue ? { error: nameIssue.message, nameError: nameIssue.message } : { error: firstIssueMessage(parsed.error) };
  }
  const { projectName, draft, customerId } = parsed.data;

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "site.create", { organizationId }) || !can(actor, "scenario.create", { organizationId })) {
    return { error: "You don't have permission to save projects." };
  }

  if (customerId) {
    const found = await customersReady()
      ? await db().select({ id: customers.id }).from(customers).where(and(eq(customers.id, customerId), eq(customers.organizationId, organizationId), isNull(customers.deletedAt))).limit(1)
      : [];
    if (!found[0]) return { error: "That customer was not found." };
  }

  const market = marketFor(draft.countryCode);
  const siteId = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(sites).values({
        id: siteId,
        organizationId,
        ...(customerId ? { customerId } : {}),
        name: projectName,
        countryCode: market.countryCode,
        timezone: market.timezone,
        gridEnabled: draft.gridAvailable,
        solarEnabled: true,
        evChargingEnabled: draft.evChargerCount > 0,
        waterPumpingEnabled: false,
        waterSourceType: null,
      }),
      db().insert(auditEvents).values({ organizationId, authUserId: session.user.id, action: "site.create", subjectType: "site", subjectId: siteId, metadata: { source: "design-studio" } }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error, "sites_org_name_unique")) {
      const message = "A project with that name already exists. Choose another name.";
      return { error: message, nameError: message };
    }
    logger.error("studio: project create failed", { reason: error instanceof Error ? error.message : "unknown" });
    return { error: "We couldn't save the project. Please try again." };
  }

  const form = new FormData();
  form.set("siteId", siteId);
  form.set("name", STUDIO_ASSESSMENT_NAME);
  form.set("draft", JSON.stringify(draft));
  // Redirects to the new project on success; only a failure returns here.
  const saved = await saveScenarioAction({}, form);
  await db().delete(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, organizationId)));
  return { error: saved.error ?? "We couldn't save the design. Please try again." };
}
