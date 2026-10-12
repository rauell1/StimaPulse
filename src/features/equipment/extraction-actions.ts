"use server";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema";
import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { createInMemoryRateLimiter } from "@/lib/security/rate-limit";
import { extractEquipment } from "@/lib/ai/equipment-extraction";
import { extractionRequestSchema, type EquipmentExtraction } from "./extraction";
const limiter = createInMemoryRateLimiter({ limit: 10, windowMs: 3_600_000 }, "equipment-extraction");
export async function extractEquipmentAction(input: unknown): Promise<{ result?: EquipmentExtraction; error?: string }> {
  const parsed = extractionRequestSchema.safeParse(input);
  if (!parsed.success) return { error: "Select a datasheet, enter the exact manufacturer and model, and confirm it is non-confidential before analysis." };
  const { data: session } = await auth.getSession();
  if (!session?.user?.emailVerified) return { error: "Sign in with a verified email to analyze equipment." };
  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId || context.degraded) return { error: "A working workspace is required." };
  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "equipment.manage", { organizationId })) return { error: "Only workspace owners and administrators can analyze equipment." };
  const [asset] = await db().select().from(uploadedAssets).where(and(eq(uploadedAssets.id, parsed.data.assetId), eq(uploadedAssets.organizationId, organizationId), isNull(uploadedAssets.deletedAt))).limit(1);
  if (!asset || asset.contentType !== "application/pdf" || !isVerifiedClean(asset) || !asset.scanSha256) return { error: "Select a PDF from this workspace after its verified clean malware scan finishes, then refresh scanned documents." };
  const limit = await limiter.check(organizationId);
  if (!limit.allowed) return { error: "Analysis temporarily unavailable. Try later." };
  try {
    const result = await extractEquipment({ objectKey: asset.objectKey, sha256: asset.scanSha256, organizationId, kind: parsed.data.kind, brand: parsed.data.brand, model: parsed.data.model });
    // Do not return results if access was revoked while the provider was working.
    const current = await resolveActor(session.user.id, organizationId);
    if (!current || !can(current, "equipment.manage", { organizationId })) return { error: "Equipment access changed. Reload the page." };
    return { result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: /^(This PDF needs OCR|Document exceeds)/.test(message) ? message : "Specifications could not be extracted. Check the document AI configuration or quota, retry, or enter values manually." };
  }
}
