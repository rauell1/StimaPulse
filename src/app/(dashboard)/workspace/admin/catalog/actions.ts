"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { recordPlatformAction } from "@/lib/platform-audit";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sizingCatalogs } from "@/db/schema";
import { isCatalogAdmin } from "@/lib/catalog-admin";
import { privilegedDenial, recordPrivilegedDenial, PrivilegedAccessError } from "@/lib/privileged-access";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { upsertById } from "./upsert-by-id";
import { adjustPrices } from "./adjust-prices";
import { logger } from "@/lib/observability/logger";
import { translateCatalog } from "@/domain/currency";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import {
  CATALOG_AUDIT_LIMIT,
  batterySchema,
  evChargerSchema,
  costBookSchema,
  governedSizingCatalogSchema,
  importedSizingCatalogSchema,
  inverterSchema,
  normalizeStoredSizingCatalog,
  panelSchema,
} from "@/domain/sizing/catalog-governance";
import type {
  BatteryProduct,
  EvChargerProduct,
  CatalogAuditEntry,
  CatalogItemGovernance,
  CostBook,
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
  apply: (catalog: SizingCatalog) => SizingCatalog | { error: string },
): Promise<CatalogActionResult> {
  if (entry.entityId.startsWith("private-")) return { error: "Use the \"Your equipment\" tab to save a new specification revision." };
  const { data: session } = await auth.getSession();
  const email = session?.user?.email;
  if (!session?.user?.emailVerified) return { error: "Verify your email before managing catalogs." };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  const isGlobalAdmin = Boolean(session?.user?.emailVerified) && isCatalogAdmin(email);
  const canManageOrganizationCatalog =
    context?.organization?.role === "owner" || context?.organization?.role === "admin";

  if (!isGlobalAdmin && (!organizationId || !canManageOrganizationCatalog)) {
    return { error: "You are not authorized to edit the catalog." };
  }
  // Global catalog edits change prices for every workspace: require recent sign-in.
  if (isGlobalAdmin) {
    const denial = privilegedDenial(session);
    if (denial) {
      await recordPrivilegedDenial(session, "catalog.global.mutation", denial);
      return { error: new PrivilegedAccessError(denial).message };
    }
  }
  const targetOrgId = isGlobalAdmin ? null : organizationId;
  await recordPlatformAction(session!.user.id, "catalog.mutation.requested", { action: entry.action, entity: entry.entity });
  const actor = email!.trim().toLowerCase();

  const conditions = [eq(sizingCatalogs.region, REGION), eq(sizingCatalogs.isActive, true)];
  if (targetOrgId) {
    conditions.push(eq(sizingCatalogs.organizationId, targetOrgId));
  } else {
    conditions.push(sql`${sizingCatalogs.organizationId} IS NULL`);
  }

  const rows = await db()
    .select()
    .from(sizingCatalogs)
    .where(and(...conditions))
    .orderBy(desc(sizingCatalogs.createdAt))
    .limit(1);

  let row = rows[0];
  let isNewFork = false;

  if (!row) {
    const globalRows = await db()
      .select()
      .from(sizingCatalogs)
      .where(
        and(
          eq(sizingCatalogs.region, REGION),
          eq(sizingCatalogs.isActive, true),
          sql`${sizingCatalogs.organizationId} IS NULL`
        )
      )
      .orderBy(desc(sizingCatalogs.createdAt))
      .limit(1);
    
    // If the region itself has no global master, fallback to the KE master
    if (!globalRows[0] && REGION !== "KE") {
      const keRows = await db()
        .select()
        .from(sizingCatalogs)
        .where(
          and(
            eq(sizingCatalogs.region, "KE"),
            eq(sizingCatalogs.isActive, true),
            sql`${sizingCatalogs.organizationId} IS NULL`
          )
        )
        .orderBy(desc(sizingCatalogs.createdAt))
        .limit(1);
      
      row = keRows[0];
    } else {
      row = globalRows[0];
    }
    isNewFork = true;
  }

  if (!row) return { error: "No active catalog was found for this region." };

  let current: SizingCatalog;
  try {
    current = normalizeStoredSizingCatalog(row);
    if (isNewFork && current.costBook.region !== REGION) {
      const targetMarket = SUPPORTED_MARKETS.find(m => m.countryCode === REGION);
      if (targetMarket) {
        current = translateCatalog(current, targetMarket.currency, REGION);
      }
    }
  } catch {
    return {
      error:
        "The stored catalog could not be read. Import a governed catalog before editing.",
    };
  }

  const at = new Date().toISOString();
  const auditEntry: CatalogAuditEntry = { at, actor, ...entry };
  const mutated = apply(current);
  if ("error" in mutated) return { error: mutated.error };
  const privateProducts = (catalog: SizingCatalog) => [...catalog.inverters, ...catalog.panels, ...catalog.batteries].filter(item => item.profile || item.id.startsWith("private-"));
  if (JSON.stringify(privateProducts(current)) !== JSON.stringify(privateProducts(mutated))) return { error: "Private equipment revisions cannot be overwritten or removed. Use the \"Your equipment\" tab to save a new revision." };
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

  if (isNewFork) {
    await db().insert(sizingCatalogs).values({
      organizationId: targetOrgId,
      slug: REGION.toLowerCase(), // e.g. "ug"
      version: next.version,
      region: next.costBook.region,
      currency: next.costBook.currency,
      source: row.source,
      governance: next.governance,
      panels: next.panels,
      inverters: next.inverters,
      batteries: next.batteries,
      cables: next.cables,
      costBook: next.costBook,
    });
  } else {
    await db()
      .update(sizingCatalogs)
      .set({
        panels: next.panels,
        inverters: next.inverters,
        batteries: next.batteries,
        cables: next.cables,
        costBook: next.costBook,
        governance: next.governance,
      })
      .where(eq(sizingCatalogs.id, row.id));
  }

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
  originalId?: string,
): Promise<CatalogActionResult> {
  const parsed = inverterSchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as InverterProduct;
  const renamed = originalId && originalId !== item.id;

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "inverter",
      entityId: item.id,
      summary: `${renamed ? `Renamed from ${originalId}. ` : ""}${item.brand} ${item.model}, ${item.ratedAcKw} kW, price ${item.price}`,
    },
    (catalog) => {
      const inverters = upsertById(catalog.inverters, item, originalId);
      if ("error" in inverters) return inverters;
      return { ...catalog, inverters };
    },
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
  originalId?: string,
): Promise<CatalogActionResult> {
  const parsed = panelSchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as PanelProduct;
  const renamed = originalId && originalId !== item.id;

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "panel",
      entityId: item.id,
      summary: `${renamed ? `Renamed from ${originalId}. ` : ""}${item.brand} ${item.model}, ${item.watts} W, price ${item.price}`,
    },
    (catalog) => {
      const panels = upsertById(catalog.panels, item, originalId);
      if ("error" in panels) return panels;
      return { ...catalog, panels };
    },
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
  originalId?: string,
): Promise<CatalogActionResult> {
  const parsed = batterySchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as BatteryProduct;
  const renamed = originalId && originalId !== item.id;

  if (item.minModulesPerBank > item.maxModulesPerBank) {
    return { error: "minModulesPerBank cannot exceed maxModulesPerBank." };
  }

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "battery",
      entityId: item.id,
      summary: `${renamed ? `Renamed from ${originalId}. ` : ""}${item.brand} ${item.model}, ${item.moduleKwh} kWh/module, price ${item.price}`,
    },
    (catalog) => {
      const batteries = upsertById(catalog.batteries, item, originalId);
      if ("error" in batteries) return batteries;
      return { ...catalog, batteries };
    },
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

export async function upsertEvChargerAction(
  input: EvChargerProduct,
  originalId?: string,
): Promise<CatalogActionResult> {
  const parsed = evChargerSchema.safeParse({
    ...input,
    governance: input.governance ?? DEFAULT_ITEM_GOVERNANCE,
  });
  if (!parsed.success) return { error: describe(parsed.error) };
  const item = parsed.data as EvChargerProduct;
  const renamed = originalId && originalId !== item.id;

  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "ev-charger",
      entityId: item.id,
      summary: `${renamed ? `Renamed from ${originalId}. ` : ""}${item.brand} ${item.model}, ${item.ratedKw} kW, price ${item.price}`,
    },
    (catalog) => {
      const evChargers = upsertById(catalog.evChargers || [], item, originalId);
      if ("error" in evChargers) return evChargers;
      return { ...catalog, evChargers };
    },
  );
}

export async function deleteEvChargerAction(
  chargerId: string,
): Promise<CatalogActionResult> {
  return mutateActiveCatalog(
    {
      action: "delete",
      entity: "ev-charger",
      entityId: chargerId,
      summary: `Removed EV charger ${chargerId}`,
    },
    (catalog) => ({
      ...catalog,
      evChargers: (catalog.evChargers || []).filter((item) => item.id !== chargerId),
    }),
  );
}

// -- Bulk price adjustment ---------------------------------------------------

export interface PriceAdjustmentResult extends CatalogActionResult {
  adjusted?: number;
}

/**
 * Scales the price of the named products by a percentage.
 *
 * The caller passes explicit ids rather than a filter expression, so what
 * is adjusted is exactly what the operator had in front of them when they
 * confirmed. Battery bank-disconnect units move with their battery, since
 * a supplier increase applies to both.
 */
export async function adjustPricesAction(
  entity: "inverter" | "panel" | "battery",
  ids: string[],
  percentChange: number,
): Promise<PriceAdjustmentResult> {
  let adjusted = 0;

  const result = await mutateActiveCatalog(
    {
      action: "upsert",
      entity,
      entityId: `bulk-${entity}-price`,
      summary: `${percentChange > 0 ? "+" : ""}${percentChange}% on ${ids.length} ${entity} price${ids.length === 1 ? "" : "s"}`,
    },
    (catalog) => {
      if (entity === "inverter") {
        const outcome = adjustPrices(catalog.inverters, ids, percentChange, ["price"]);
        if ("error" in outcome) return outcome;
        adjusted = outcome.adjusted;
        return { ...catalog, inverters: outcome.items };
      }
      if (entity === "panel") {
        const outcome = adjustPrices(catalog.panels, ids, percentChange, ["price"]);
        if ("error" in outcome) return outcome;
        adjusted = outcome.adjusted;
        return { ...catalog, panels: outcome.items };
      }
      const outcome = adjustPrices(catalog.batteries, ids, percentChange, [
        "price",
        "bduPrice",
      ]);
      if ("error" in outcome) return outcome;
      adjusted = outcome.adjusted;
      return { ...catalog, batteries: outcome.items };
    },
  );

  if (result.error) return result;
  return { adjusted };
}

// -- Cost book ---------------------------------------------------------------

/**
 * Updates the balance-of-system rates and taxes.
 *
 * `currency`, `region`, and `source` are identity and provenance rather
 * than pricing levers, and `region` in particular must keep matching the
 * row that serves this catalog, so they are carried over from the stored
 * cost book and never taken from the caller.
 */
export async function upsertCostBookAction(
  input: Omit<CostBook, "currency" | "region" | "source">,
): Promise<CatalogActionResult> {
  return mutateActiveCatalog(
    {
      action: "upsert",
      entity: "cost-book",
      entityId: "cost-book",
      summary: `Installation ${input.installationFrac}, VAT ${input.vatFrac}, mounting ${input.mountingPerKwp}/kWp`,
    },
    (catalog) => {
      const parsed = costBookSchema.safeParse({
        currency: catalog.costBook.currency,
        region: catalog.costBook.region,
        source: catalog.costBook.source,
        ...input,
      });
      if (!parsed.success) return { error: describe(parsed.error) };
      return { ...catalog, costBook: parsed.data as CostBook };
    },
  );
}

// -- Import ------------------------------------------------------------------

export interface CatalogImportResult extends CatalogActionResult {
  applied?: {
    inverters: number;
    panels: number;
    batteries: number;
    fromVersion: string | null;
    intoVersion: string;
  };
}

/**
 * Replaces the live catalog's products, cables, and cost book with the
 * contents of a previously exported snapshot.
 *
 * This is the counterpart to export, and the way operator price edits
 * survive a code-side catalog version bump: export before the deploy,
 * import after it. The snapshot supplies data only. The row's version,
 * source, and governance identity are kept, because those describe the
 * catalog the application is serving, not the file being restored.
 */
export async function importCatalogAction(
  json: string,
): Promise<CatalogImportResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: "That file is not valid JSON." };
  }

  const parsed = importedSizingCatalogSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: `The snapshot is not a valid catalog. ${describe(parsed.error)}` };
  }
  const snapshot = parsed.data;
  let applied: CatalogImportResult["applied"];

  const result = await mutateActiveCatalog(
    {
      action: "upsert",
      entity: "cost-book",
      entityId: "catalog-import",
      summary: `Imported ${snapshot.inverters.length} inverters, ${snapshot.panels.length} panels, ${snapshot.batteries.length} batteries${snapshot.version ? ` from ${snapshot.version}` : ""}`,
    },
    (catalog) => {
      // A snapshot from another market would silently redenominate every
      // price in this row, so refuse rather than guess.
      if (snapshot.costBook.currency !== catalog.costBook.currency) {
        return {
          error: `The snapshot is priced in ${snapshot.costBook.currency} but this catalog uses ${catalog.costBook.currency}.`,
        };
      }
      if (snapshot.costBook.region !== catalog.costBook.region) {
        return {
          error: `The snapshot is for region ${snapshot.costBook.region} but this catalog serves ${catalog.costBook.region}.`,
        };
      }
      applied = {
        inverters: snapshot.inverters.length,
        panels: snapshot.panels.length,
        batteries: snapshot.batteries.length,
        fromVersion: snapshot.version ?? null,
        intoVersion: catalog.version,
      };
      return {
        ...catalog,
        panels: snapshot.panels as PanelProduct[],
        inverters: snapshot.inverters as InverterProduct[],
        batteries: snapshot.batteries as BatteryProduct[],
        cables: snapshot.cables,
        costBook: snapshot.costBook as CostBook,
      };
    },
  );

  if (result.error) return result;
  return { applied };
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
  if (!session?.user?.emailVerified || !isCatalogAdmin(session?.user?.email)) {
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

// -- Reset -------------------------------------------------------------------

/**
 * Deactivates the current organization's custom catalog rows, falling back
 * to the global default catalog.
 */
export async function resetCatalogAction(): Promise<CatalogActionResult> {
  const { data: session } = await auth.getSession();
  const email = session?.user?.email;
  if (!session?.user?.emailVerified) return { error: "Verify your email before managing catalogs." };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  const canManageOrganizationCatalog =
    context?.organization?.role === "owner" || context?.organization?.role === "admin";

  if (!organizationId) {
    if (isCatalogAdmin(email)) {
      return { error: "Global admins cannot reset the base catalog. Edit the values directly." };
    }
    return { error: "You must be in an organization to reset its catalog." };
  }
  if (!isCatalogAdmin(email) && !canManageOrganizationCatalog) {
    return { error: "You are not authorized to reset the catalog." };
  }

  try {
    const equipmentRows = await db().select({ id: sizingCatalogs.id }).from(sizingCatalogs).where(and(eq(sizingCatalogs.organizationId, organizationId), eq(sizingCatalogs.region, REGION), eq(sizingCatalogs.isActive, true), sql`${sizingCatalogs.slug} LIKE 'workspace-equipment-%'`)).limit(1);
    if (equipmentRows.length) return { error: "This workspace has equipment revisions. Use the \"Your equipment\" tab to revise them; resetting would hide saved model selections." };
    await recordPlatformAction(session.user.id, "catalog.reset.requested", { organizationId });
    await db()
      .update(sizingCatalogs)
      .set({ isActive: false })
      .where(
        and(
          eq(sizingCatalogs.organizationId, organizationId),
          eq(sizingCatalogs.region, REGION),
          eq(sizingCatalogs.isActive, true)
        )
      );
    return {};
  } catch (error) {
    logger.error("Failed to reset catalog", { error });
    return { error: "Failed to reset catalog to system defaults." };
  }
}
