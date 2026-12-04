import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { Client } from "@upstash/qstash";
import { db } from "@/db";
import { jobOutbox } from "@/db/schema";
import { serverEnv } from "@/lib/config/env";
import { expireStalledRuns } from "./run-recovery";
import { markWorkPending } from "./work-signal";
export type JobKind = "authoritative-run" | "optimization-study" | "report-artifact";
const routes: Record<JobKind, string> = { "authoritative-run": "authoritative-runs", "optimization-study": "optimization", "report-artifact": "report-artifacts" };
export function outboxInsert(kind: JobKind, entityId: string, organizationId: string) {
  // The insert usually runs inside a batch that commits later; the
  // reconciliation keeps a fresh marker for CLEAR_AFTER_MS to cover that.
  void markWorkPending();
  return db().insert(jobOutbox).values({ kind, entityId, organizationId }).onConflictDoNothing();
}
export function jobFence(kind: JobKind, entityId: string, attemptId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM job_outbox j JOIN organizations o ON o.id=j.organization_id WHERE j.kind=${kind} AND j.entity_id=${entityId}::uuid AND j.attempt_id=${attemptId}::uuid AND j.state='running' AND j.lease_until>now() AND o.deleted_at IS NULL)`;
}
/** Atomic claim; a 5 minute lease exceeds the bounded worker request lifetime.
 * Retry attempts respect backoff even under direct page recovery or callbacks.
 * A first delivery may start immediately: publication sets a future watchdog.
 */
export async function claimJob(kind: JobKind, entityId: string) {
  const attemptId = crypto.randomUUID();
  const rows = await db().execute(sql`UPDATE job_outbox j SET state='running', attempt_id=${attemptId}::uuid,
    attempts=attempts+1, lease_until=now()+interval '5 minutes', updated_at=now()
    WHERE kind=${kind} AND entity_id=${entityId}::uuid AND attempts<5
      AND (attempts=0 OR next_attempt_at<=now())
      AND (state IN ('pending','dispatched') OR (state='running' AND lease_until<=now()))
      AND EXISTS(SELECT 1 FROM organizations o WHERE o.id=j.organization_id AND o.deleted_at IS NULL)
    RETURNING id`);
  // A claimed job can be interrupted; the reconciliation must look again.
  if (rows.rows.length) await markWorkPending();
  return rows.rows.length ? attemptId : null;
}
export async function finishJob(kind: JobKind, entityId: string, attemptId: string, success: boolean) {
  await db().execute(sql`UPDATE job_outbox SET state=${success ? "succeeded" : "pending"}, lease_until=NULL,
    next_attempt_at=now()+interval '1 minute', updated_at=now()
    WHERE kind=${kind} AND entity_id=${entityId}::uuid AND attempt_id=${attemptId}::uuid AND state='running' AND lease_until>now()`);
  // A retry or a follow-up report artifact may now be due.
  await markWorkPending();
}
/** Persisted publication intent survives failed publish and ambiguous acknowledgements. */
export async function dispatchOutbox(limit = 20) {
  const env = serverEnv();
  // An interrupted acknowledgement can leave a failed delivery beside a completed
  // record. Close only work whose terminal outcome is independently persisted.
  await db().execute(sql`UPDATE job_outbox j SET state='succeeded',lease_until=NULL,
    dispatch_lease_until=NULL,attempt_id=NULL,updated_at=now()
    WHERE j.state='failed' AND (
      (j.kind='authoritative-run' AND EXISTS (
        SELECT 1 FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
        WHERE r.id=j.entity_id AND s.organization_id=j.organization_id AND r.status IN ('succeeded','cancelled')))
      OR (j.kind='optimization-study' AND EXISTS (
        SELECT 1 FROM optimization_studies s WHERE s.id=j.entity_id AND s.organization_id=j.organization_id AND s.status IN ('succeeded','cancelled')))
      OR (j.kind='report-artifact' AND EXISTS (
        SELECT 1 FROM generated_reports g WHERE g.calculation_run_id=j.entity_id AND g.organization_id=j.organization_id
          AND g.format='json' AND g.status='succeeded'))
    )`);
  // Applies in inline mode too: killed requests must not leave runs queued forever.
  await expireStalledRuns();
  // Terminal entities can outlive an interrupted finishJob call. Reconcile
  // their delivery intent before republishing so the queue cannot grow forever.
  await db().execute(sql`UPDATE job_outbox j SET
    state=CASE WHEN (j.kind='authoritative-run' AND EXISTS(SELECT 1 FROM calculation_runs r WHERE r.id=j.entity_id AND r.status IN ('succeeded','cancelled')))
      OR (j.kind='optimization-study' AND EXISTS(SELECT 1 FROM optimization_studies s WHERE s.id=j.entity_id AND s.status IN ('succeeded','cancelled')))
      THEN 'succeeded' ELSE 'failed' END,
    lease_until=NULL,dispatch_lease_until=NULL,attempt_id=NULL,updated_at=now()
    WHERE j.state IN ('pending','dispatched','running') AND (j.lease_until IS NULL OR j.lease_until<=now())
    AND (j.dispatch_lease_until IS NULL OR j.dispatch_lease_until<=now())
    AND ((j.kind='authoritative-run' AND EXISTS(SELECT 1 FROM calculation_runs r WHERE r.id=j.entity_id AND r.status IN ('succeeded','cancelled','failed')))
      OR (j.kind='optimization-study' AND EXISTS(SELECT 1 FROM optimization_studies s WHERE s.id=j.entity_id AND s.status IN ('succeeded','cancelled','failed'))))`);
  await db().execute(sql`WITH stale AS (
    SELECT j.id,j.entity_id,j.kind FROM job_outbox j
    WHERE j.state IN ('pending','dispatched','running') AND (j.lease_until IS NULL OR j.lease_until<=now())
      AND (j.dispatch_lease_until IS NULL OR j.dispatch_lease_until<=now())
      AND j.created_at<now()-interval '15 minutes'
      AND ((j.kind='optimization-study' AND EXISTS(SELECT 1 FROM optimization_studies s WHERE s.id=j.entity_id
        AND s.status IN ('queued','running') AND s.updated_at<now()-interval '15 minutes'))
        OR (j.kind IN ('authoritative-run','report-artifact') AND NOT EXISTS(SELECT 1 FROM calculation_runs r WHERE r.id=j.entity_id))
        OR (j.kind='optimization-study' AND NOT EXISTS(SELECT 1 FROM optimization_studies s WHERE s.id=j.entity_id)))
    FOR UPDATE OF j SKIP LOCKED
  ), closed AS (
    UPDATE job_outbox j SET state='failed',lease_until=NULL,dispatch_lease_until=NULL,attempt_id=NULL,updated_at=now()
    FROM stale t WHERE j.id=t.id RETURNING j.kind,j.entity_id
  ) UPDATE optimization_studies s SET status='failed',completed_at=now(),updated_at=now()
    FROM closed j WHERE j.kind='optimization-study' AND s.id=j.entity_id AND s.status IN ('queued','running')`);
  if (env.BACKGROUND_JOBS_MODE !== "qstash" && env.REPORT_ARTIFACTS_MODE !== "blob") return { published: 0, failed: 0 };
  if (!env.QSTASH_TOKEN || !env.APP_BASE_URL) throw new Error("Background delivery requires QStash and the application base URL.");
  await db().execute(sql`UPDATE job_outbox SET state='failed', updated_at=now() WHERE attempts>=5 AND state NOT IN ('succeeded','failed') AND (lease_until IS NULL OR lease_until<=now())`);
  await db().execute(sql`UPDATE calculation_runs r SET status='failed',completed_at=now(),failure_code='retry-exhausted',failure_message='Background execution was interrupted too often. Contact support.'
    FROM job_outbox j WHERE j.kind='authoritative-run' AND j.entity_id=r.id AND j.state='failed' AND r.status IN ('queued','running')`);
  await db().execute(sql`UPDATE optimization_studies s SET status='failed',completed_at=now(),updated_at=now()
    FROM job_outbox j WHERE j.kind='optimization-study' AND j.entity_id=s.id AND j.state='failed' AND s.status IN ('queued','running')`);
  if (env.REPORT_ARTIFACTS_MODE === "blob") await db().execute(sql`INSERT INTO job_outbox (kind,entity_id,organization_id)
    SELECT 'report-artifact',r.id,s.organization_id FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id
    JOIN sites s ON s.id=c.site_id JOIN organizations o ON o.id=s.organization_id
    WHERE r.authority='authoritative' AND r.status='succeeded' AND o.deleted_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM generated_reports g WHERE g.calculation_run_id=r.id AND g.format='json' AND g.status='succeeded')
    ON CONFLICT(kind,entity_id) DO NOTHING`);
  const due = await db().execute(sql`WITH due AS (SELECT j.id FROM job_outbox j JOIN organizations o ON o.id=j.organization_id
    WHERE o.deleted_at IS NULL AND j.state IN ('pending','dispatched','running') AND j.next_attempt_at<=now()
      AND (j.lease_until IS NULL OR j.lease_until<=now()) AND (j.dispatch_lease_until IS NULL OR j.dispatch_lease_until<=now())
      AND j.attempts<5 ORDER BY j.next_attempt_at FOR UPDATE OF j SKIP LOCKED LIMIT ${limit})
    UPDATE job_outbox j SET dispatch_lease_until=now()+interval '1 minute', dispatch_attempts=dispatch_attempts+1
    FROM due WHERE j.id=due.id RETURNING j.id,j.kind,j.entity_id,j.dispatch_attempts`);
  const client = new Client({ token: env.QSTASH_TOKEN!, baseUrl: env.QSTASH_URL });
  let published=0, failed=0;
  for (const row of due.rows) {
    const kind=row.kind as JobKind;
    try {
      if (!(kind in routes)) throw new Error("Unsupported job kind");
      await client.publishJSON({url:new URL(`/api/jobs/${routes[kind]}`,env.APP_BASE_URL!).toString(),
        body: kind === "optimization-study" ? {type:kind,studyId:row.entity_id} : {type:kind,runId:row.entity_id},
        deduplicationId:`${row.id}-${row.dispatch_attempts}`, retries:5, timeout:60,
        flowControl:{key:kind,parallelism:2}, label:kind});
      await db().execute(sql`UPDATE job_outbox SET state=CASE WHEN state='running' AND lease_until>now() THEN state ELSE 'dispatched' END,
        dispatch_lease_until=NULL,next_attempt_at=now()+interval '5 minutes',updated_at=now() WHERE id=${row.id}::uuid AND state NOT IN ('succeeded','failed')`);
      published++;
    } catch {
      await db().execute(sql`UPDATE job_outbox SET dispatch_lease_until=NULL,next_attempt_at=now()+interval '1 minute' * LEAST(60,dispatch_attempts),updated_at=now() WHERE id=${row.id}::uuid`);
      failed++;
    }
  }
  return {published,failed};
}
