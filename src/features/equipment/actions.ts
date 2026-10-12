"use server";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { governedSizingCatalogSchema } from "@/domain/sizing/catalog-governance";
import { db } from "@/db";
import { sizingCatalogs, uploadedAssets } from "@/db/schema";
import { appendEquipmentRevision, equipmentSubmissionSchema } from "./profiles";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { logger } from "@/lib/observability/logger";

export async function saveEquipmentProfile(input: unknown): Promise<{ error?: string; savedId?: string }> {
  const { data: session } = await auth.getSession();
  if (!session?.user?.emailVerified) return { error: "Sign in with a verified email to manage equipment." };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId || context?.degraded) return { error: "A working workspace is required." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "equipment.manage", { organizationId })) return { error: "Only workspace owners and administrators can manage equipment." };
  // Region is supplied separately; tenancy and identity always come from the session.
  const request = input as { region?: unknown; submission?: unknown };
  const region = typeof request?.region === "string" ? request.region : "";
  if (!SUPPORTED_MARKETS.some(market => market.countryCode === region)) return { error: "Select a supported equipment market." };
  const parsed = equipmentSubmissionSchema.safeParse(request?.submission);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the equipment specifications." };
  try {
    if (parsed.data.datasheetAssetId) {
      const assets = await db().select({ id: uploadedAssets.id, scanStatus: uploadedAssets.scanStatus, scanVerifiedAt: uploadedAssets.scanVerifiedAt }).from(uploadedAssets)
        .where(and(eq(uploadedAssets.id, parsed.data.datasheetAssetId), eq(uploadedAssets.organizationId, organizationId), isNull(uploadedAssets.deletedAt))).limit(1);
      if (!assets[0] || !isVerifiedClean(assets[0])) return { error: "The datasheet attachment must belong to this workspace and finish a verified clean malware scan before saving." };
    }
    const current = await loadSizingCatalog(organizationId, region);
    if (current.costBook.region !== region) return { error: "Equipment market could not be resolved. Reload and select a supported market." };
    // One successor per parent catalog version. The database's existing unique index
    // prevents concurrent editors from overwriting each other's specifications.
    const version = `equipment-${createHash("sha256").update(current.version).digest("hex").slice(0, 48)}`;
    const at = new Date().toISOString();
    const id = `private-${randomUUID()}`;
    const next = governedSizingCatalogSchema.parse(appendEquipmentRevision(current, parsed.data, { id, profileId: randomUUID(), at }, version));
    const database = db();
    const catalogId = randomUUID();
    const mutation = database.insert(sizingCatalogs).values({ id: catalogId, organizationId, slug: `workspace-equipment-${region.toLowerCase()}`, version,
      region, currency: next.costBook.currency, source: next.source, governance: next.governance,
      panels: next.panels, inverters: next.inverters, batteries: next.batteries, cables: next.cables,
      evChargers: next.evChargers, costBook: next.costBook }).onConflictDoNothing().returning({ id: sizingCatalogs.id });
    const metadata = JSON.stringify({ productId: id, kind: parsed.data.kind, catalogVersion: version, effectiveFrom: parsed.data.effectiveFrom });
    const [rows] = await database.batch([mutation, database.execute(sql`INSERT INTO audit_events (organization_id, auth_user_id, action, subject_type, metadata)
      SELECT ${organizationId}::uuid, ${session.user.id}, 'equipment.profile.saved', 'equipment', ${metadata}::jsonb
      WHERE EXISTS (SELECT 1 FROM sizing_catalogs WHERE id=${catalogId}::uuid AND organization_id=${organizationId}::uuid)`)]);
    if (!rows.length) return { error: "Equipment changed while you were editing. Reload and try again." };
    revalidatePath("/workspace/equipment"); revalidatePath("/workspace/plan"); revalidatePath("/workspace/simulate"); revalidatePath("/workspace/projects", "layout");
    return { savedId: id };
  } catch (error) {
    logger.warn("equipment profile save failed", { reason: error instanceof Error ? error.name : "unknown" });
    return { error: error instanceof Error && /Reload|not found|limit reached|Future equipment/.test(error.message) ? error.message : "Equipment could not be saved. Reload to check whether it was recorded before retrying." };
  }
}
