"use server";
import { requireCurrentLegalAcceptance, LegalAcceptanceError } from "@/features/legal/service";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/observability/logger";
import { normalizeEmailForClaim } from "./claim-email";
import { findClaimableImport, executeClaim } from "./v1-claim";
import { getWorkspaceContext } from "./queries";
import type { ActionState } from "./schemas";

export async function claimV1DataAction(
  // Signature required by useActionState; neither argument carries input -
  // the claim is derived entirely from the verified session.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _previous: ActionState,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _formData: FormData,
): Promise<ActionState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  // Both sides must be verified - never attach on an unverified address.
  if (session.user.emailVerified !== true) {
    return {
      error:
        "Verify your email address first - V1 data only attaches to a verified account.",
    };
  }

  // One-org workspace for now: claiming replaces creating a fresh org.
  const context = await getWorkspaceContext();
  if (context?.organization) {
    return {
      error:
        "This account already has a workspace. Multi-workspace claiming isn't supported yet - contact support.",
    };
  }

  const claim = await findClaimableImport(
    normalizeEmailForClaim(session.user.email ?? ""),
  );
  if (!claim) {
    return { error: "No claimable V1 data was found for this email." };
  }

  try { await requireCurrentLegalAcceptance(session.user.id); }
  catch (error) { return { error: error instanceof LegalAcceptanceError ? error.message : "Legal acceptance could not be checked. Try again later." }; }
  try {
    await executeClaim(claim, session.user.id);
  } catch (error) {
    logger.error("v1 claim failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { error: "Claiming failed. Please try again." };
  }

  revalidatePath("/workspace");
  redirect("/workspace");
}
