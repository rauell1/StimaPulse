import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { AI_DATA_USE_ATTESTATION } from "@/features/uploads/schemas";
import { UNSCANNED_STATUS } from "@/lib/uploads/scan-policy";

export const engineeringSearchInputSchema = z.object({
  query: z.string().trim().min(2).max(1_000),
  category: z.enum(["standard", "regulation", "pvsyst"]).optional(),
}).strict();

export type EngineeringSearchInput = z.infer<typeof engineeringSearchInputSchema>;

export interface EngineeringSearchResult {
  sourceTitle: string;
  category: EngineeringSearchInput["category"];
  section: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  excerpt: string;
}

export async function searchEngineeringKnowledge(
  organizationId: string,
  input: EngineeringSearchInput,
): Promise<EngineeringSearchResult[]> {
  const result = await db().execute(sql`
    SELECT s.source_title, c.category, c.section, c.page_start, c.page_end, c.content
    FROM engineering_knowledge_chunks c
    JOIN engineering_knowledge_sources s ON s.id = c.source_id
    JOIN uploaded_assets a ON a.id = s.uploaded_asset_id AND a.organization_id = s.organization_id
    WHERE c.organization_id = ${organizationId}::uuid
      AND s.organization_id = ${organizationId}::uuid
      AND s.status = 'indexed'
      AND a.deleted_at IS NULL
      AND a.ai_data_use = ${AI_DATA_USE_ATTESTATION}
      AND a.scan_status IN ('clean', ${UNSCANNED_STATUS})
      AND a.scan_verified_at IS NOT NULL
      AND (${input.category ?? null}::text IS NULL OR c.category = ${input.category ?? null})
      AND to_tsvector('english', c.content) @@ plainto_tsquery('english', ${input.query})
    ORDER BY ts_rank(to_tsvector('english', c.content), plainto_tsquery('english', ${input.query})) DESC,
      c.page_start NULLS LAST, c.chunk_index
    LIMIT 6
  `);
  return result.rows.map((row) => ({
    sourceTitle: String(row.source_title),
    category: String(row.category) as NonNullable<EngineeringSearchInput["category"]>,
    section: row.section == null ? null : String(row.section),
    pageStart: row.page_start == null ? null : Number(row.page_start),
    pageEnd: row.page_end == null ? null : Number(row.page_end),
    excerpt: String(row.content).slice(0, 4_000),
  }));
}
