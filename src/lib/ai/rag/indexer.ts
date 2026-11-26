import "server-only";

import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { engineeringKnowledgeChunks, engineeringKnowledgeSources, uploadedAssets } from "@/db/schema";
import { AI_DATA_USE_ATTESTATION } from "@/features/uploads/schemas";
import { isVerifiedClean } from "@/lib/uploads/scan-policy";
import { chunkMarkdown } from "./chunker";

export type EngineeringKnowledgeCategory = "standard" | "regulation" | "pvsyst";

export interface ParsedKnowledgePage {
  page: number;
  markdown: string;
}

export async function indexEngineeringMarkdown(input: {
  organizationId: string;
  uploadedAssetId: string;
  sourceTitle: string;
  category: EngineeringKnowledgeCategory;
  contentSha256: string;
  pages: ParsedKnowledgePage[];
}) {
  if (!/^[a-f0-9]{64}$/.test(input.contentSha256)) throw new Error("Invalid source document hash.");
  if (input.pages.length === 0 || input.pages.some((page) => !Number.isInteger(page.page) || page.page < 1)) {
    throw new Error("At least one valid source page is required.");
  }
  if (!input.sourceTitle.trim() || input.sourceTitle.length > 255) throw new Error("Invalid source title.");

  const [asset] = await db().select().from(uploadedAssets).where(and(
    eq(uploadedAssets.id, input.uploadedAssetId),
    eq(uploadedAssets.organizationId, input.organizationId),
  )).limit(1);
  if (!asset || !isVerifiedClean(asset) || asset.aiDataUse !== AI_DATA_USE_ATTESTATION) {
    throw new Error("Knowledge indexing requires an organization-owned, verified-clean, AI-attested document.");
  }
  if (asset.scanSha256 !== input.contentSha256) throw new Error("Source document hash does not match the security scan.");

  const source = await db().insert(engineeringKnowledgeSources).values({
    organizationId: input.organizationId,
    uploadedAssetId: input.uploadedAssetId,
    category: input.category,
    sourceTitle: input.sourceTitle,
    contentSha256: input.contentSha256,
    status: "processing",
    startedAt: new Date(),
    attempts: sql`${engineeringKnowledgeSources.attempts} + 1`,
    lastError: null,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: [engineeringKnowledgeSources.uploadedAssetId, engineeringKnowledgeSources.category],
    set: {
      sourceTitle: input.sourceTitle,
      contentSha256: input.contentSha256,
      status: "processing",
      extractedData: null,
      startedAt: new Date(),
      attempts: sql`${engineeringKnowledgeSources.attempts} + 1`,
      lastError: null,
      updatedAt: new Date(),
    },
  }).returning({ id: engineeringKnowledgeSources.id });
  const sourceId = source[0]?.id;
  if (!sourceId) throw new Error("Knowledge source could not be initialized.");

  try {
    const chunks = input.pages.flatMap((page) =>
      chunkMarkdown(page.markdown).map((chunk) => ({
        organizationId: input.organizationId,
        sourceId,
        category: input.category,
        chunkIndex: 0,
        section: chunk.section,
        pageStart: page.page,
        pageEnd: page.page,
        content: chunk.content,
        contentSha256: createHash("sha256").update(chunk.content).digest("hex"),
      }))
    ).map((chunk, index) => ({ ...chunk, chunkIndex: index }));
    if (chunks.length === 0) throw new Error("No non-empty knowledge chunks were produced.");

    await db().batch([
      db().delete(engineeringKnowledgeChunks).where(eq(engineeringKnowledgeChunks.sourceId, sourceId)),
      db().insert(engineeringKnowledgeChunks).values(chunks),
      db().update(engineeringKnowledgeSources).set({
        status: "indexed",
        lastError: null,
        updatedAt: new Date(),
      }).where(and(
        eq(engineeringKnowledgeSources.id, sourceId),
        eq(engineeringKnowledgeSources.organizationId, input.organizationId),
      )),
    ]);
    return { sourceId, chunksIndexed: chunks.length };
  } catch (error) {
    await db().update(engineeringKnowledgeSources).set({
      status: "failed",
      lastError: "Indexing failed. Retry after confirming the source document is readable.",
      updatedAt: new Date(),
    }).where(and(
      eq(engineeringKnowledgeSources.id, sourceId),
      eq(engineeringKnowledgeSources.organizationId, input.organizationId),
    ));
    throw error;
  }
}
