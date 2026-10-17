import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { scenarios, sites } from "@/db/schema";
import { balancedWeightsError, balancedWeightsFromRatios, type BalancedWeights } from "@/domain/optimizer";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { firstIssueMessage } from "@/features/workspace/schemas";
import { can, type Action } from "@/lib/authz/policy";

export async function authorizeDecisionAction(action: Action) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) throw new Error("Sign in and choose an organization first.");
  const actor = {
    authUserId: context.authUserId,
    organizationId: organization.id,
    role: organization.role,
    displayName: context.displayName,
    planTier: organization.planTier,
    planExpiresAt: organization.planExpiresAt,
  };
  if (!can(actor, action, { organizationId: organization.id })) {
    // Tell a Free organization that the plan, not the role, is the blocker.
    const roleAllows = can({ ...actor, planTier: "pro", planExpiresAt: null }, action, { organizationId: organization.id });
    throw new Error(roleAllows
      ? "This is a Pro feature. An owner or admin can request Pro from Plan and usage."
      : "You don't have permission for this action.");
  }
  return actor;
}

export function decisionActionError(error: unknown): string {
  if (error instanceof z.ZodError) return firstIssueMessage(error);
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}

export async function ownedDecisionScenario(scenarioId: string, organizationId: string) {
  const rows = await db().select({ id: scenarios.id, countryCode: sites.countryCode }).from(scenarios)
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(and(eq(scenarios.id, scenarioId), eq(sites.organizationId, organizationId))).limit(1);
  return rows[0] ?? null;
}

export function readBalancedWeights(formData: FormData, objective: string): BalancedWeights | undefined {
  if (objective !== "balanced") return undefined;
  const ratios: BalancedWeights = {
    lifecycleCost: Number(formData.get("weightLifecycleCost")),
    renewableShortfall: Number(formData.get("weightRenewableShortfall")),
    unserved: Number(formData.get("weightUnserved")),
  };
  const error = balancedWeightsError(ratios);
  if (error) throw new Error(error);
  return balancedWeightsFromRatios(ratios);
}
