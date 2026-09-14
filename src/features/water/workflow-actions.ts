"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, boreholeAssets, sites, waterWorkflowRecords } from "@/db/schema";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { logger } from "@/lib/observability/logger";
import { parseWaterRecord, summarizeWaterRecord } from "./workflow-engine";

export type WorkflowState = { error?: string; success?: string };
const envelope = z.object({
  id: z.string().uuid(), boreholeId: z.string().uuid(), kind: z.string().max(50),
  title: z.string().trim().min(1).max(200), recordDate: z.string().date(),
  data: z.string().max(80_000),
});

export async function saveWaterWorkflowRecord(_state: WorkflowState, form: FormData): Promise<WorkflowState> {
  const parsed = envelope.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the title, date and record contents. Records are limited to 80,000 characters." };
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: "Sign in to save a record." };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return { error: "An organization is required." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "site.update", { organizationId })) return { error: "You do not have permission to save water records." };

  let data;
  try { data = parseWaterRecord(parsed.data.kind, JSON.parse(parsed.data.data)); }
  catch (error) { return { error: error instanceof Error ? error.message : "Check the record values." }; }
  const summary = summarizeWaterRecord(parsed.data.kind, data);
  const { id, boreholeId, kind, title, recordDate } = parsed.data;
  try {
    const owned = await db().select({ id: boreholeAssets.id }).from(boreholeAssets)
      .innerJoin(sites, eq(sites.id, boreholeAssets.siteId))
      .where(and(eq(boreholeAssets.id, boreholeId), eq(boreholeAssets.organizationId, organizationId),
        eq(sites.organizationId, organizationId), eq(sites.waterPumpingEnabled, true),
        isNull(boreholeAssets.deletedAt), isNull(sites.deletedAt))).limit(1);
    if (!owned.length) return { error: "Enabled water asset not found in this organization." };
    // A reused form token returns the saved result, rather than creating a second record.
    const existing = await db().select({ id: waterWorkflowRecords.id }).from(waterWorkflowRecords)
      .where(and(eq(waterWorkflowRecords.id, id), eq(waterWorkflowRecords.organizationId, organizationId), eq(waterWorkflowRecords.boreholeId, boreholeId))).limit(1);
    if (existing.length) return { success: "This record has already been saved." };
    await db().batch([
      db().insert(waterWorkflowRecords).values({ id, organizationId, boreholeId, kind, title, recordDate, data, summary, createdBy: session.user.id }),
      db().insert(auditEvents).values({ organizationId, authUserId: session.user.id, action: "water.record.create", subjectType: "water-record", subjectId: id, metadata: { boreholeId, kind } }),
    ]);
  } catch {
    logger.error("water-record-save-failed", { organizationId, boreholeId, kind });
    return { error: "The record could not be saved. Please retry; your entries are still in the form." };
  }
  revalidatePath(`/workspace/water/${boreholeId}`);
  return { success: "Record saved. Create a new record for the next revision or service update." };
}
