"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auditEvents, boreholeAssets, sites, testPumpingRecords } from "@/db/schema";
import { calculateTestPumping } from "@/domain/water-engineering";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { boreholeSchema, enableWaterSchema, testPumpingSchema, type WaterActionState } from "./schemas";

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

export async function enableWaterAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = enableWaterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the site configuration." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to change this site." };
  const owned = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId), isNull(sites.deletedAt))).limit(1);
  if (!owned[0]) return { error: "Site not found." };
  await db().batch([
    db().update(sites).set({ waterPumpingEnabled: true, waterSourceType: parsed.data.waterSourceType, updatedAt: new Date() }).where(and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId))),
    db().insert(auditEvents).values({ organizationId: context.organizationId, authUserId: context.authUserId, action: "water.enable", subjectType: "site", subjectId: parsed.data.siteId }),
  ]);
  revalidatePath("/workspace/water");
  revalidatePath("/workspace/projects");
  return { success: "Water & Pumping enabled for this site." };
}

export async function createBoreholeAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = boreholeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the borehole details." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add assets." };
  const site = await db().select({ id: sites.id }).from(sites).where(and(eq(sites.id, parsed.data.siteId), eq(sites.organizationId, context.organizationId), eq(sites.waterPumpingEnabled, true), isNull(sites.deletedAt))).limit(1);
  if (!site[0]) return { error: "Enable Water & Pumping for this site first." };
  const boreholeId = crypto.randomUUID();
  try {
    await db().batch([
      db().insert(boreholeAssets).values({ id: boreholeId, organizationId: context.organizationId, ...parsed.data }),
      db().insert(auditEvents).values({ organizationId: context.organizationId, authUserId: context.authUserId, action: "water.borehole.create", subjectType: "borehole", subjectId: boreholeId }),
    ]);
  } catch {
    return { error: "The asset code must be unique within this site." };
  }
  revalidatePath("/workspace/water");
  return { success: "Borehole passport created." };
}

export async function createTestPumpingAction(_state: WaterActionState, formData: FormData): Promise<WaterActionState> {
  const parsed = testPumpingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the test-pumping values." };
  const context = await mutationContext();
  if (!context) return { error: "You do not have permission to add test records." };
  const owned = await db().select({ id: boreholeAssets.id }).from(boreholeAssets).where(and(eq(boreholeAssets.id, parsed.data.boreholeId), eq(boreholeAssets.organizationId, context.organizationId), isNull(boreholeAssets.deletedAt))).limit(1);
  if (!owned[0]) return { error: "Borehole not found." };
  let derived;
  try {
    derived = calculateTestPumping(parsed.data);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid pumping test." };
  }
  await db().batch([
    db().insert(testPumpingRecords).values({ ...parsed.data, ...derived, createdBy: context.authUserId }),
    db().update(boreholeAssets).set({ testedYieldM3H: parsed.data.pumpingRateM3H, updatedAt: new Date() }).where(eq(boreholeAssets.id, parsed.data.boreholeId)),
    db().insert(auditEvents).values({ organizationId: context.organizationId, authUserId: context.authUserId, action: "water.test-pumping.create", subjectType: "borehole", subjectId: parsed.data.boreholeId }),
  ]);
  revalidatePath("/workspace/water");
  return { success: `Test saved. Drawdown ${derived.drawdownM.toFixed(2)} m; specific capacity ${derived.specificCapacityM3HPerM.toFixed(2)} m³/h/m.` };
}
