"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { logger } from "@/lib/observability/logger";
import {
  CATALOG_AUDIT_LIMIT,
  batterySchema,
  governedSizingCatalogSchema,
  inverterSchema,
  normalizeStoredSizingCatalog,
  panelSchema,
} from "@/domain/sizing/catalog-governance";
import type {
  BatteryProduct,
  CatalogAuditEntry,
  CatalogItemGovernance,
  InverterProduct,
  PanelProduct,
  SizingCatalog,
} from "@/domain/sizing/catalog";

export interface CatalogActionResult {
  error?: string;
}

const REGION = "KE";

/**
 * Operator-added products are live by default. lifecycleStatus is
 * provenance metadata; it does not gate engine selection.
 */
const DEFAULT_ITEM_GOVERNANCE: CatalogItemGovernance = {
  lifecycleStatus: "active",
  referenceUrl: null,
  replacedById: null,
};

/** Renders the first zod issue as a single operator-readable sentence. */
function describe(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "The submitted values are not valid.";
  const path = issue.path.filter((part) => typeof part !== "number").join(".");
  return path ? `${path}: ${issue.message}` : issue.message;
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const next = list.filter((entry) => entry.id !== item.id);
  next.push(item);
  return next.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Loads the active catalog, applies one mutation, and writes it back only
 * when the whole resulting document still satisfies the governed catalog
 * schema.
 *
 * Validating the entire catalog (not just the edited item) is deliberate:
 * `loadSizingCatalog` falls back to the in-code default when a stored row
 * fails to parse, so an invalid write would silently revert every price on
 * the live site. Rejecting the write here keeps that from ever happening.
 */
async function mutateActiveCatalog(
  entry: Pick<CatalogAuditEntry, "action" | "entity" | "entityId" | "summary">,
  apply: (catalog: SizingCatalog) => SizingCatalog,
): Promise<CatalogActionResult> {
  const { data: session } = await auth.getSession();
  const email = session?.user?.email;
  if (!isCatalogAdmin(email)) {
    return { error: "You are not authorized to edit the catalog." };
  }
  const actor = email!.trim().toLowerCase();

  const rows = await db()
    .select()
    .from(sizingCatalogs)
    .where(
      and(eq(sizingCatalogs.region, REGION), eq(sizingCatalogs.isActive, true)),
    )
    .orderBy(desc(sizingCatalogs.createdAt))
    .limit(1);

  const row = rows[0];
  if (!row) return { error: "No active catalog was found for this region." };

  let current: SizingCatalog;
  try {
    current = normalizeStoredSizingCatalog(row);
  } catch {
    return {
      error:
        "The stored catalog could not be read. Import a governed catalog before editing.",
    };
  }

  const at = new Date().toISOString();
  const auditEntry: CatalogAuditEntry = { at, actor, ...entry };
  const mutated = apply(current);
  const candidate: SizingCatalog = {
    ...mutated,
    governance: {
      ...mutated.governance,
      operatorEditedAt: at,
      auditLog: [auditEntry, ...(current.governance.auditLog ?? [])].slice(
        0,
        CATALOG_AUDIT_LIMIT,
      ),
    },
  };

  const parsed = governedSizingCatalogSchema.safeParse(candidate);
  if (!parsed.success) return { error: describe(parsed.error) };
  const next = parsed.data as SizingCatalog;

  await db()
    .update(sizingCatalogs)
    .set({
      panels: next.panels,
      inverters: next.inverters,
      batteries: next.batteries,
      governance: next.governance,
    })
    .where(eq(sizingCatalogs.id, row.id));

  logger.info("catalog-admin-mutation", {
    actor,
    action: auditEntry.action,
    entity: auditEntry.entity,
    entityId: auditEntry.entityId,
    catalogVersion: next.version,
  });

  // Every surface that sizes a system reads this catalog.
  revalidatePath("/workspace/admin/catalog");
  revalidatePath("/workspace/plan");
  revalidatePath("/workspace/simulate");
  revalidatePath("/workspace/projects", "layout");
  return {};
}

// -- Inverters ---------------------------------------------------------------

export async function upsertInverterAction(
  input: InverterProduct,
): Promise<CatalogActionResult> {
  const parsed = inverterSchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as InverterProduct;

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "inverter",
      entityId: item.id,
      summary: `${item.brand} ${item.model}, ${item.ratedAcKw} kW, price ${item.price}`,
    },
    (catalog) => ({ ...catalog, inverters: upsertById(catalog.inverters, item) }),
  );
}

export async function deleteInverterAction(
  inverterId: string,
): Promise<CatalogActionResult> {
  return mutateActiveCatalog(
    {
      action: "delete",
      entity: "inverter",
      entityId: inverterId,
      summary: `Removed inverter ${inverterId}`,
    },
    (catalog) => ({
      ...catalog,
      inverters: catalog.inverters.filter((item) => item.id !== inverterId),
    }),
  );
}

// -- Panels ------------------------------------------------------------------

export async function upsertPanelAction(
  input: PanelProduct,
): Promise<CatalogActionResult> {
  const parsed = panelSchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as PanelProduct;

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "panel",
      entityId: item.id,
      summary: `${item.brand} ${item.model}, ${item.watts} W, price ${item.price}`,
    },
    (catalog) => ({ ...catalog, panels: upsertById(catalog.panels, item) }),
  );
}

export async function deletePanelAction(
  panelId: string,
): Promise<CatalogActionResult> {
  return mutateActiveCatalog(
    {
      action: "delete",
      entity: "panel",
      entityId: panelId,
      summary: `Removed panel ${panelId}`,
    },
    (catalog) => ({
      ...catalog,
      panels: catalog.panels.filter((item) => item.id !== panelId),
    }),
  );
}

// -- Batteries ---------------------------------------------------------------

export async function upsertBatteryAction(
  input: BatteryProduct,
): Promise<CatalogActionResult> {
  const parsed = batterySchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as BatteryProduct;

  if (item.minModulesPerBank > item.maxModulesPerBank) {
    return { error: "minModulesPerBank cannot exceed maxModulesPerBank." };
  }

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "battery",
      entityId: item.id,
      summary: `${item.brand} ${item.model}, ${item.moduleKwh} kWh/module, price ${item.price}`,
    },
    (catalog) => ({ ...catalog, batteries: upsertById(catalog.batteries, item) }),
  );
}

export async function deleteBatteryAction(
  batteryId: string,
): Promise<CatalogActionResult> {
  return mutateActiveCatalog(
    {
      action: "delete",
      entity: "battery",
      entityId: batteryId,
      summary: `Removed battery ${batteryId}`,
    },
    (catalog) => ({
      ...catalog,
      batteries: catalog.batteries.filter((item) => item.id !== batteryId),
    }),
  );
}

// -- Export ------------------------------------------------------------------

/**
 * Returns the live catalog as formatted JSON so an operator can snapshot
 * their edits before a code-side catalog version bump replaces this row.
 */
export async function exportCatalogAction(): Promise<
  CatalogActionResult & { json?: string; filename?: string }
> {
  const { data: session } = await auth.getSession();
  if (!isCatalogAdmin(session?.user?.email)) {
    return { error: "You are not authorized to export the catalog." };
  }

  const rows = await db()
    .select()
    .from(sizingCatalogs)
    .where(
      and(eq(sizingCatalogs.region, REGION), eq(sizingCatalogs.isActive, true)),
    )
    .orderBy(desc(sizingCatalogs.createdAt))
    .limit(1);

  const row = rows[0];
  if (!row) return { error: "No active catalog was found for this region." };

  try {
    const catalog = normalizeStoredSizingCatalog(row);
    return {
      json: JSON.stringify(catalog, null, 2),
      filename: `sizing-catalog-${REGION}-${catalog.version}.json`,
    };
  } catch {
    return { error: "The stored catalog could not be read." };
  }
}
