import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { retryableJob } from "@/lib/jobs/retry-eligibility";
export type FailedJob = { id: string; kind: string; organization: string; entityId: string; attempts: number; dispatchAttempts: number; failureCode: string | null; entityStatus: string | null; retryable: boolean; updatedAt: string };
/** Admin-only caller. Do not expose arbitrary provider errors, payloads or document contents. */
export async function loadFailedJobs(): Promise<FailedJob[]> {
  const result = await db().execute(sql`SELECT j.id,j.kind,o.name AS organization,j.entity_id AS "entityId",
    j.attempts,j.dispatch_attempts AS "dispatchAttempts",j.updated_at AS "updatedAt",
    CASE WHEN j.kind='authoritative-run' THEN r.failure_code ELSE NULL END AS "failureCode",
    CASE WHEN j.kind='optimization-study' THEN s.status ELSE r.status END AS "entityStatus",
    ${retryableJob()} AS retryable
    FROM job_outbox j JOIN organizations o ON o.id=j.organization_id
    LEFT JOIN calculation_runs r ON r.id=j.entity_id AND j.kind IN ('authoritative-run','report-artifact')
    LEFT JOIN optimization_studies s ON s.id=j.entity_id AND j.kind='optimization-study'
    WHERE j.state='failed' AND o.deleted_at IS NULL ORDER BY j.updated_at DESC LIMIT 50`);
  return result.rows.map(row => ({ ...row, updatedAt: new Date(row.updatedAt as string).toISOString() })) as FailedJob[];
}
