import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const RUN_DEADLINE_MINUTES = 15;

/** Close expired jobs before marking runs failed; locks exclude concurrent worker claims. */
export async function expireStalledRuns(organizationId?: string, scenarioId?: string) {
  const scope = organizationId ? sql`o.id=${organizationId}::uuid` : sql`true`;
  const project = scenarioId ? sql`r.scenario_id=${scenarioId}::uuid` : sql`true`;
  const result = await db().execute(sql`
    WITH stale AS (
      SELECT j.id, j.entity_id FROM job_outbox j
      JOIN calculation_runs r ON r.id=j.entity_id
      JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
      JOIN organizations o ON o.id=s.organization_id
      WHERE j.kind='authoritative-run' AND j.organization_id=o.id
        AND r.authority='authoritative' AND r.status IN ('queued','running')
        AND o.deleted_at IS NULL AND c.deleted_at IS NULL AND s.deleted_at IS NULL
        AND ${scope} AND ${project}
        AND (j.lease_until IS NULL OR j.lease_until<=now())
        AND (j.dispatch_lease_until IS NULL OR j.dispatch_lease_until<=now())
        AND (j.state='failed' OR j.attempts>=5 OR
          COALESCE((SELECT max(e.created_at) FROM calculation_run_events e
            WHERE e.run_id=r.id AND e.event_type='retry-requested'),j.created_at)
          < now()-make_interval(mins => ${RUN_DEADLINE_MINUTES}))
      FOR UPDATE OF j SKIP LOCKED
    ), closed AS (
      UPDATE job_outbox j SET state='failed', lease_until=NULL, dispatch_lease_until=NULL,
        attempt_id=NULL, updated_at=now() FROM stale t WHERE j.id=t.id RETURNING j.entity_id
    ), job_runs AS (
      UPDATE calculation_runs r SET status='failed', completed_at=now(),
        failure_code='execution-interrupted',
        failure_message='This calculation could not finish. Please try again. If it happens again, contact support.'
      FROM closed t WHERE r.id=t.entity_id AND r.status IN ('queued','running') RETURNING r.id
    ), orphans AS (
      UPDATE calculation_runs r SET status='failed',completed_at=now(),failure_code='execution-interrupted',
        failure_message='This calculation could not start. Please try again.'
      FROM scenarios c JOIN sites s ON s.id=c.site_id JOIN organizations o ON o.id=s.organization_id
      WHERE r.scenario_id=c.id AND r.authority='authoritative' AND r.status IN ('queued','running')
        AND o.deleted_at IS NULL AND c.deleted_at IS NULL AND s.deleted_at IS NULL
        AND ${scope} AND ${project}
        AND r.created_at < now()-make_interval(mins => ${RUN_DEADLINE_MINUTES})
        AND NOT EXISTS(SELECT 1 FROM job_outbox j WHERE j.kind='authoritative-run' AND j.entity_id=r.id)
      RETURNING r.id
    ), done AS (
      SELECT id FROM job_runs UNION ALL SELECT id FROM orphans
    ), events AS (
      INSERT INTO calculation_run_events(run_id,sequence,event_type)
      SELECT d.id,GREATEST(100,COALESCE((SELECT max(e.sequence) FROM calculation_run_events e WHERE e.run_id=d.id),0)+1),'failed'
      FROM done d ON CONFLICT DO NOTHING
    ) SELECT id FROM done`);
  return result.rows.length;
}

/** The run transition, event and queue closure are atomic and organization-fenced. */
export async function terminateRun(organizationId: string, runId: string, status: "failed" | "cancelled", authUserId?: string) {
  const result = await db().execute(sql`
    WITH closed AS (
      UPDATE job_outbox j SET state=${status === "cancelled" ? "succeeded" : "failed"},
        lease_until=NULL,dispatch_lease_until=NULL,attempt_id=NULL,updated_at=now()
      WHERE j.kind='authoritative-run' AND j.entity_id=${runId}::uuid AND j.organization_id=${organizationId}::uuid
        AND EXISTS (SELECT 1 FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id
          JOIN sites s ON s.id=c.site_id WHERE r.id=j.entity_id AND s.organization_id=${organizationId}::uuid
          AND r.status IN ('queued','running')) RETURNING j.entity_id
    ), done AS (
      UPDATE calculation_runs r SET status=${status},completed_at=now(),
        failure_code=${status === "failed" ? "execution-interrupted" : null},
        failure_message=${status === "failed" ? "This calculation was interrupted. Please try again." : null}
      FROM scenarios c JOIN sites s ON s.id=c.site_id
      WHERE r.id=${runId}::uuid AND r.scenario_id=c.id AND s.organization_id=${organizationId}::uuid
        AND r.status IN ('queued','running')
        AND (EXISTS(SELECT 1 FROM closed) OR NOT EXISTS(SELECT 1 FROM job_outbox j WHERE j.kind='authoritative-run' AND j.entity_id=r.id))
      RETURNING r.id,r.scenario_id
    ), events AS (
      INSERT INTO calculation_run_events(run_id,sequence,event_type)
      SELECT d.id,GREATEST(${status === "cancelled" ? 99 : 100},COALESCE((SELECT max(e.sequence) FROM calculation_run_events e WHERE e.run_id=d.id),0)+1),${status}
      FROM done d ON CONFLICT DO NOTHING
    ), audit AS (
      INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type,subject_id)
      SELECT ${organizationId}::uuid,${authUserId ?? null},${status === "cancelled" ? "run.cancel" : "run.execution-failed"},'calculation_run',d.id
      FROM done d WHERE ${Boolean(authUserId)}
    ) SELECT id,scenario_id FROM done`);
  return result.rows.length > 0;
}
