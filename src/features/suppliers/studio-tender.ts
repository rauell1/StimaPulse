"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, procurementRfqs } from "@/db/schema";
import { rfqLineSchema } from "@/domain/procurement";
import { authorizeDecisionAction as authorize, decisionActionError as toActionError, ownedDecisionScenario as ownedScenario } from "@/features/decision-platform/action-context";
import { RFQ_LINE_LIMIT } from "@/features/studio/bom-rfq";
import { quotaFailure } from "@/lib/security/reservations";

const studioTenderSchema = z.object({
  scenarioId: z.string().uuid("Choose the project option this tender belongs to."),
  title: z.string().trim().min(3, "Give the tender a title.").max(160),
  currency: z.string().regex(/^[A-Z]{3}$/),
  lines: z.array(rfqLineSchema).min(1, "Select at least one bill of materials line.").max(RFQ_LINE_LIMIT),
}).superRefine((value, context) => {
  if (new Set(value.lines.map(line => line.id)).size !== value.lines.length) context.addIssue({ code: "custom", path: ["lines"], message: "Tender lines must have unique identifiers." });
});

export type StudioTenderState = { error?: string; rfqId?: string };

/**
 * Creates a draft supplier tender from the Studio bill of materials in one
 * step. The tender stays a draft until suppliers are invited from the
 * project's procurement page, where quotes are normalized and ranked.
 */
export async function createStudioTenderAction(input: unknown): Promise<StudioTenderState> {
  try {
    const actor = await authorize("procurement.manage");
    const tender = studioTenderSchema.parse(input);
    if (!await ownedScenario(tender.scenarioId, actor.organizationId)) throw new Error("That project option was not found.");
    const rfqId = crypto.randomUUID();
    await db().batch([
      db().insert(procurementRfqs).values({ id: rfqId, organizationId: actor.organizationId, scenarioId: tender.scenarioId, title: tender.title, evaluationCurrency: tender.currency, lines: tender.lines, createdBy: actor.authUserId }),
      db().insert(auditEvents).values({ organizationId: actor.organizationId, authUserId: actor.authUserId, action: "procurement.create", subjectType: "procurement_rfq", subjectId: rfqId, metadata: { actorName: actor.displayName, source: "studio-bom", lineCount: tender.lines.length } }),
    ]);
    revalidatePath("/workspace/decisions");
    return { rfqId };
  } catch (error) {
    return { error: quotaFailure(error) ? "You have reached today's usage limit. Try again tomorrow." : toActionError(error) };
  }
}
