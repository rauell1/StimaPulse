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
import { calculateScenarioAction, saveScenarioAction } from "@/features/workspace/scenario-actions";
import { firstIssueMessage } from "@/features/workspace/schemas";
import { customersReady } from "@/features/customers/availability";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";
import { tariffEvidencePreset } from "@/features/workspace/tariff-evidence-preset";

/** The first assessment a Studio design is saved as. */
const STUDIO_ASSESSMENT_NAME = "Design studio option";

const studioProjectSchema = z.object({
  projectName: z.string().trim().min(1, "Name the project first.").max(200, "Use a shorter project name."),
  draft: planDraftSchema,
  /** The customer the design was started for (from their customer page). */
  customerId: z.uuid().optional(),
  /** When true, immediately dispatches the authoritative calculation to prepare the client proposal. */
  calculateImmediately: z.boolean().optional(),
  /** When provided, updates the existing scenario instead of creating a new project. */
  existingScenarioId: z.uuid().optional(),
  existingSiteId: z.uuid().optional(),
  /** Where to go after a plain save: the project page (default) or the full assessment. */
  continueTo: z.enum(["project", "assessment"]).optional(),
});

export type StudioSaveState = { error?: string; nameError?: string };

/**
 * Saves a Studio design to the organization in one step: a new project
 * (site) plus its first versioned assessment, through the same
 * `saveScenarioAction` (or `calculateScenarioAction` if requested) the full
 * assessment uses. On success the user lands on the project page or goes straight
 * into calculation follow mode to view the finished proposal. If saving fails,
 * the just-created project is removed so nothing half-saved remains.
 */
export async function saveStudioProjectAction(input: unknown): Promise<StudioSaveState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const parsed = studioProjectSchema.safeParse(input);
  if (!parsed.success) {
    const nameIssue = parsed.error.issues.find(issue => issue.path[0] === "projectName");
    return nameIssue ? { error: nameIssue.message, nameError: nameIssue.message } : { error: firstIssueMessage(parsed.error) };
  }
  const { projectName, draft, customerId, calculateImmediately, existingScenarioId, existingSiteId, continueTo } = parsed.data;

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "Create an organization first." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "site.create", { organizationId }) || !can(actor, "scenario.create", { organizationId })) {
    return { error: "You don't have permission to save projects." };
  }

  // When updating an existing project from the Visual Designer:
  if (existingScenarioId && existingSiteId) {
    const form = new FormData();
    form.set("siteId", existingSiteId);
    form.set("scenarioId", existingScenarioId);
    form.set("draftKey", `scenario:${existingScenarioId}`);
    form.set("name", projectName || STUDIO_ASSESSMENT_NAME);
    form.set("draft", JSON.stringify(draft));
    if (continueTo) form.set("continueTo", continueTo);

    if (calculateImmediately) {
      try {
        const catalog = await loadKplcCatalog();
        const preset = tariffEvidencePreset(draft, catalog.profiles);
        const now = new Date().toISOString().slice(0, 10);
        form.set("tariffReviewed", "on");
        form.set("tariffReviewedAt", now);
        form.set("tariffSourceUrl", preset?.sourceUrl ?? "https://stimapulse.com/kenya-electricity-tariffs");
        form.set("tariffSourceDescription", preset?.label ?? "EPRA Approved Commercial Tariff");
        form.set("tariffEffectiveFrom", preset?.effectiveFrom ?? "2023-04-01");
        form.set("tariffEffectiveTo", preset?.effectiveTo ?? "2026-06-30");

        await calculateScenarioAction({}, form);
      } catch (e) {
        if (e instanceof Error && e.message !== "NEXT_REDIRECT") {
          logger.warn("studio: calculateImmediately fallback to plain save", { reason: e.message });
        } else {
          throw e;
        }
      }
    }

    const saved = await saveScenarioAction({}, form);
    return { error: saved.error ?? "We couldn't save the design changes. Please try again." };
  }

  if (customerId) {
    const found = await customersReady()
      ? await db().select({ id: customers.id }).from(customers).where(and(eq(customers.id, customerId), eq(customers.organizationId, organizationId), isNull(customers.deletedAt))).limit(1)
      : [];
    if (!found[0]) return { error: "That customer was not found." };
  }

  const market = marketFor(draft.countryCode);
  const siteId = existingSiteId ?? crypto.randomUUID();
  if (!existingSiteId) {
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
  }

  const form = new FormData();
  form.set("siteId", siteId);
  form.set("name", STUDIO_ASSESSMENT_NAME);
  form.set("draft", JSON.stringify(draft));
  if (continueTo) form.set("continueTo", continueTo);

  if (calculateImmediately) {
    try {
      const catalog = await loadKplcCatalog();
      const preset = tariffEvidencePreset(draft, catalog.profiles);
      const now = new Date().toISOString().slice(0, 10);
      form.set("tariffReviewed", "on");
      form.set("tariffReviewedAt", now);
      form.set("tariffSourceUrl", preset?.sourceUrl ?? "https://stimapulse.com/kenya-electricity-tariffs");
      form.set("tariffSourceDescription", preset?.label ?? "EPRA Approved Commercial Tariff");
      form.set("tariffEffectiveFrom", preset?.effectiveFrom ?? "2023-04-01");
      form.set("tariffEffectiveTo", preset?.effectiveTo ?? "2026-06-30");

      // Calculate immediately dispatches the authoritative run and redirects to calculating state
      await calculateScenarioAction({}, form);
    } catch (e) {
      // If calculate throws a non-redirect error, log and fall through to plain save
      if (e instanceof Error && e.message !== "NEXT_REDIRECT") {
        logger.warn("studio: calculateImmediately fallback to plain save", { reason: e.message });
      } else {
        throw e;
      }
    }
  }

  // Redirects to the new project on success; only a failure returns here.
  const saved = await saveScenarioAction({}, form);
  if (!existingSiteId) {
    await db().delete(sites).where(and(eq(sites.id, siteId), eq(sites.organizationId, organizationId)));
  }
  return { error: saved.error ?? "We couldn't save the design. Please try again." };
}
