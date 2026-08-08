"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  auditEvents,
  boreholeAssets,
  pumpAssets,
  sites,
  testPumpingRecords,
  waterAssetDocuments,
  waterAssetEvents,
  waterManualReadings,
  waterTanks,
} from "@/db/schema";
import { calculateTestPumping } from "@/domain/water-engineering";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import {
  boreholeSchema,
  enableWaterSchema,
  manualReadingSchema,
  pumpAssetSchema,
  testPumpingSchema,
  waterAssetEventSchema,
  waterDocumentSchema,
  waterDemandSchema,
  waterTankSchema,
  type WaterActionState,
} from "./schemas";

async function mutationContext() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return null;
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "site.update", { organizationId })) return null;
  return { authUserId: session.user.id, organizationId };
}

async function assertBoreholeOwnership(organizationId: string, boreholeId: string) {
  const rows = await db()
    .select({ id: boreholeAssets.id })
    .from(boreholeAssets)
    .where(
      and(
        eq(boreholeAssets.id, boreholeId),
        eq(boreholeAssets.organizationId, organizationId),
        isNull(boreholeAssets.deletedAt),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Enable water module
// ---------------------------------------------------------------------------

export async function enableWaterAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = enableWaterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the site configuration." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to change this site." };
  const owned = await db()
    .select({ id: sites.id })
    .from(sites)
    .where(and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId), isNull(sites.deletedAt)))
    .limit(1);
  if (!owned[0]) return { error: "Site not found." };
  await db().batch([
    db()
      .update(sites)
      .set({ waterPumpingEnabled: true, waterSourceType: parsed.data.waterSourceType, updatedAt: new Date() })
      .where(and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId))),
    db()
      .insert(auditEvents)
      .values({
        organizationId: context.organizationId,
        authUserId: context.authUserId,
        action: "water.enable",
        subjectType: "site",
        subjectId: parsed.data.siteId,
      }),
  ]);
  revalidatePath("/workspace/water");
  revalidatePath("/workspace/projects");
  return { success: "Water & Pumping enabled for this site." };
}

// ---------------------------------------------------------------------------
// Borehole
// ---------------------------------------------------------------------------

export async function createBoreholeAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = boreholeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the borehole details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add assets." };
  const site = await db()
    .select({ id: sites.id })
    .from(sites)
    .where(
      and(
        eq(sites.id, parsed.data.siteId),
        eq(sites.organizationId, context.organizationId),
        eq(sites.waterPumpingEnabled, true),
        isNull(sites.deletedAt),
      ),
    )
    .limit(1);
  if (!site[0]) return { error: "Enable Water & Pumping for this site first." };
  const boreholeId = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(boreholeAssets).values({ id: boreholeId, organizationId: context.organizationId, ...parsed.data }),
      db()
        .insert(auditEvents)
        .values({
          organizationId: context.organizationId,
          authUserId: context.authUserId,
          action: "water.borehole.create",
          subjectType: "borehole",
          subjectId: boreholeId,
        }),
    ]);
  } catch {
    return { error: "The asset code must be unique within this site." };
  }
  revalidatePath("/workspace/water");
  return { success: "Borehole passport created." };
}

// ---------------------------------------------------------------------------
// Test pumping
// ---------------------------------------------------------------------------

export async function createTestPumpingAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = testPumpingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the test-pumping values." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add test records." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  let derived;
  try {
    derived = calculateTestPumping(parsed.data);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid pumping test." };
  }
  await db().batch([
    db().insert(testPumpingRecords).values({ ...parsed.data, ...derived, createdBy: context.authUserId }),
    db()
      .update(boreholeAssets)
      .set({ testedYieldM3H: parsed.data.pumpingRateM3H, updatedAt: new Date() })
      .where(eq(boreholeAssets.id, parsed.data.boreholeId)),
    db()
      .insert(auditEvents)
      .values({
        organizationId: context.organizationId,
        authUserId: context.authUserId,
        action: "water.test-pumping.create",
        subjectType: "borehole",
        subjectId: parsed.data.boreholeId,
      }),
  ]);
  revalidatePath("/workspace/water");
  revalidatePath(`/workspace/water/${parsed.data.boreholeId}`);
  return { success: `Test saved. Drawdown ${derived.drawdownM.toFixed(2)} m; specific capacity ${derived.specificCapacityM3HPerM.toFixed(2)} m³/h/m.` };
}

// ---------------------------------------------------------------------------
// Pump asset
// ---------------------------------------------------------------------------

export async function upsertPumpAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const raw = Object.fromEntries(formData);
  const parsed = pumpAssetSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the pump details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add assets." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  const { boreholeId, installationDate, ...rest } = parsed.data;
  const values = {
    boreholeId,
    ...rest,
    installationDate: installationDate || undefined,
  };

  const existingPump = await db()
    .select({ id: pumpAssets.id })
    .from(pumpAssets)
    .where(eq(pumpAssets.boreholeId, boreholeId))
    .limit(1);

  if (existingPump[0]) {
    await db()
      .update(pumpAssets)
      .set({ ...rest, installationDate: installationDate || undefined, updatedAt: new Date() })
      .where(eq(pumpAssets.id, existingPump[0].id));
  } else {
    await db().insert(pumpAssets).values(values);
  }

  revalidatePath(`/workspace/water/${boreholeId}`);
  return { success: "Pump asset saved." };
}

// ---------------------------------------------------------------------------
// Water tanks
// ---------------------------------------------------------------------------

export async function createTankAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = waterTankSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the tank details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add assets." };
  const site = await db()
    .select({ id: sites.id })
    .from(sites)
    .where(
      and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId), isNull(sites.deletedAt)),
    )
    .limit(1);
  if (!site[0]) return { error: "Site not found." };
  await db().insert(waterTanks).values({ organizationId: context.organizationId, ...parsed.data });
  revalidatePath("/workspace/water");
  return { success: "Tank added." };
}

export async function deleteTankAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const tankId = formData.get("tankId");
  if (typeof tankId !== "string" || !tankId) return { error: "Invalid tank." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission." };
  await db()
    .delete(waterTanks)
    .where(and(eq(waterTanks.id, tankId), eq(waterTanks.organizationId, context.organizationId)));
  revalidatePath("/workspace/water");
  return { success: "Tank removed." };
}

// ---------------------------------------------------------------------------
// Asset timeline events
// ---------------------------------------------------------------------------

export async function createEventAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = waterAssetEventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the event details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  await db().insert(waterAssetEvents).values({
    organizationId: context.organizationId,
    createdBy: context.authUserId,
    ...parsed.data,
  });
  revalidatePath(`/workspace/water/${parsed.data.boreholeId}`);
  return { success: "Event recorded." };
}

// ---------------------------------------------------------------------------
// Document vault (URL-based references)
// ---------------------------------------------------------------------------

export async function createDocumentAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = waterDocumentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the document details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  await db().insert(waterAssetDocuments).values({
    organizationId: context.organizationId,
    uploadedBy: context.authUserId,
    mimeType: "application/octet-stream",
    confirmedAt: new Date(),
    ...parsed.data,
  });
  revalidatePath(`/workspace/water/${parsed.data.boreholeId}`);
  return { success: "Document registered." };
}

// ---------------------------------------------------------------------------
// Water demand (saved to borehole)
// ---------------------------------------------------------------------------

export async function saveWaterDemandAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = waterDemandSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the demand values." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  await db()
    .update(boreholeAssets)
    .set({
      demandM3Day: parsed.data.estimatedDemandM3Day,
      demandCategory: parsed.data.demandCategory,
      demandNotes: parsed.data.notes,
      updatedAt: new Date(),
    })
    .where(eq(boreholeAssets.id, parsed.data.boreholeId));
  revalidatePath(`/workspace/water/${parsed.data.boreholeId}`);
  return { success: "Water demand saved." };
}

// ---------------------------------------------------------------------------
// Manual readings
// ---------------------------------------------------------------------------

export async function createManualReadingAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = manualReadingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reading values." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission." };
  if (!(await assertBoreholeOwnership(context.organizationId, parsed.data.boreholeId))) {
    return { error: "Borehole not found." };
  }
  await db().insert(waterManualReadings).values({
    organizationId: context.organizationId,
    createdBy: context.authUserId,
    ...parsed.data,
  });
  revalidatePath(`/workspace/water/${parsed.data.boreholeId}`);
  return { success: "Reading recorded." };
}
