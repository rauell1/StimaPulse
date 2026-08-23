"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import { clearCatalogCache } from "@/features/workspace/sizing-catalog-source";
import type {
  InverterProduct,
  PanelProduct,
  BatteryProduct,
} from "@/domain/sizing/catalog";

const ADMIN_EMAIL = "royokola3@gmail.com";

async function requireOwner() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (session.user.email?.toLowerCase() !== ADMIN_EMAIL) redirect("/workspace");
  return session.user;
}

async function getActiveCatalogRow(region = "KE") {
  const rows = await db()
    .select()
    .from(sizingCatalogs)
    .where(and(eq(sizingCatalogs.region, region), eq(sizingCatalogs.isActive, true)))
    .orderBy(desc(sizingCatalogs.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

// ── Inverters ────────────────────────────────────────────────────────────────

export async function upsertInverterAction(inverter: InverterProduct): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.inverters as InverterProduct[]).filter((i) => i.id !== inverter.id);
  list.push(inverter);
  list.sort((a, b) => a.id.localeCompare(b.id));

  await db()
    .update(sizingCatalogs)
    .set({ inverters: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}

export async function deleteInverterAction(inverterId: string): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.inverters as InverterProduct[]).filter((i) => i.id !== inverterId);

  await db()
    .update(sizingCatalogs)
    .set({ inverters: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}

// ── Panels ───────────────────────────────────────────────────────────────────

export async function upsertPanelAction(panel: PanelProduct): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.panels as PanelProduct[]).filter((p) => p.id !== panel.id);
  list.push(panel);
  list.sort((a, b) => a.id.localeCompare(b.id));

  await db()
    .update(sizingCatalogs)
    .set({ panels: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}

export async function deletePanelAction(panelId: string): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.panels as PanelProduct[]).filter((p) => p.id !== panelId);

  await db()
    .update(sizingCatalogs)
    .set({ panels: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}

// ── Batteries ────────────────────────────────────────────────────────────────

export async function upsertBatteryAction(battery: BatteryProduct): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.batteries as BatteryProduct[]).filter((b) => b.id !== battery.id);
  list.push(battery);
  list.sort((a, b) => a.id.localeCompare(b.id));

  await db()
    .update(sizingCatalogs)
    .set({ batteries: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}

export async function deleteBatteryAction(batteryId: string): Promise<{ error?: string }> {
  await requireOwner();
  const row = await getActiveCatalogRow();
  if (!row) return { error: "No active catalog found." };

  const list = (row.batteries as BatteryProduct[]).filter((b) => b.id !== batteryId);

  await db()
    .update(sizingCatalogs)
    .set({ batteries: list })
    .where(eq(sizingCatalogs.id, row.id));

  clearCatalogCache();
  revalidatePath("/workspace/admin/catalog");
  return {};
}
