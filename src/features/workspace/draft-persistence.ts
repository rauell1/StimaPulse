import { sql } from "drizzle-orm";
import type { AssessmentDraftValue } from "./assessment-draft";

function activeOwner(organizationId: string, userId: string) {
  return sql`EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id
    WHERE m.organization_id=${organizationId}::uuid AND m.auth_user_id=${userId} AND m.role IN ('owner','admin','member')
      AND o.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=${userId}))`;
}
export function writeDraftQuery(organizationId: string, userId: string, key: string, revision: number, value: AssessmentDraftValue) {
  const serialized = JSON.stringify(value);
  return revision === 0
    ? sql`INSERT INTO assessment_drafts(organization_id,auth_user_id,draft_key,value)
        SELECT ${organizationId}::uuid,${userId},${key},${serialized}::text::jsonb WHERE ${activeOwner(organizationId,userId)}
        ON CONFLICT(organization_id,auth_user_id,draft_key) DO NOTHING RETURNING revision,updated_at`
    : sql`UPDATE assessment_drafts SET value=${serialized}::text::jsonb,revision=revision+1,updated_at=now()
        WHERE organization_id=${organizationId}::uuid AND auth_user_id=${userId} AND draft_key=${key} AND revision=${revision}
          AND ${activeOwner(organizationId,userId)} RETURNING revision,updated_at`;
}
/** A tombstone fences requests still in flight when the published assessment is saved. */
export function finishDraftQuery(organizationId: string, userId: string, key: string) {
  return sql`INSERT INTO assessment_drafts(organization_id,auth_user_id,draft_key,value)
    VALUES(${organizationId}::uuid,${userId},${key},NULL)
    ON CONFLICT(organization_id,auth_user_id,draft_key) DO UPDATE SET value=NULL,revision=assessment_drafts.revision+1,updated_at=now()`;
}
