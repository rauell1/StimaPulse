import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { loadHeartbeats } from "./heartbeat-store";
import { evaluateOperations } from "./heartbeat";
/** Reconciliation runs every 30 minutes; offline after two missed runs plus slack. */
export const DISPATCHER_OFFLINE_AFTER_MS = 65 * 60 * 1000;
export async function loadOperationsStatus() {
  const [jobs, scans, heartbeats] = await Promise.all([
    db().execute(sql`SELECT count(*) FILTER (WHERE j.state IN ('pending','dispatched'))::int AS queued,
      count(*) FILTER (WHERE j.state='failed')::int AS failed,
      count(*) FILTER (WHERE j.state='running' AND j.lease_until<=now())::int AS expired,
      COALESCE(max(extract(epoch FROM now()-COALESCE((SELECT max(a.created_at) FROM platform_audit_events a
        WHERE a.action='job.retry' AND a.metadata->>'jobId'=j.id::text),j.created_at))) FILTER (WHERE j.state IN ('pending','dispatched')),0)::int AS oldest_seconds
      FROM job_outbox j JOIN organizations o ON o.id=j.organization_id WHERE o.deleted_at IS NULL`),
    db().execute(sql`SELECT count(*) FILTER(WHERE a.scan_status IN ('pending','scanning'))::int AS pending_scans,
      count(*) FILTER(WHERE a.scan_status IN ('pending','scanning') AND a.created_at<now()-interval '10 minutes')::int AS overdue_scans,
      count(*) FILTER(WHERE a.scan_status='failed' AND a.created_at>now()-interval '24 hours')::int AS recent_failed_scans,
      count(*) FILTER(WHERE a.analysis_status='processing' AND (a.analysis_started_at IS NULL OR a.analysis_started_at<now()-interval '4 minutes'))::int AS interrupted_analyses,
      count(*) FILTER(WHERE a.analysis_status='failed' AND a.analysis_started_at>now()-interval '24 hours')::int AS recent_failed_analyses
      FROM uploaded_assets a JOIN organizations o ON o.id=a.organization_id WHERE a.deleted_at IS NULL AND o.deleted_at IS NULL`), loadHeartbeats()
  ]);
  const queue=jobs.rows[0];
  const report=evaluateOperations(scans.rows[0] as Parameters<typeof evaluateOperations>[0],heartbeats);
  const dispatcher=heartbeats.find(h=>h.component==='job-dispatcher');
  const backgroundReasons: string[]=[];
  const reasons=[...report.reasons];
  if(Number(queue.oldest_seconds)>300) backgroundReasons.push('job_backlog_over_5_minutes');
  if(Number(queue.expired)>0) backgroundReasons.push('expired_job_leases');
  if(Number(queue.failed)>0) backgroundReasons.push('exhausted_jobs');
  // The reconciliation runs every 30 minutes (cron-job.org); allow one missed run plus slack.
  if(Number(queue.queued)>0 && (!dispatcher || Date.now()-dispatcher.lastSeenAt.getTime()>DISPATCHER_OFFLINE_AFTER_MS)) backgroundReasons.push('dispatcher_offline');
  if(dispatcher?.status==='failed') backgroundReasons.push('dispatcher_failed');
  reasons.push(...backgroundReasons);
  return {background:{status:backgroundReasons.length?'attention_required':'ok',reasons:backgroundReasons},status:reasons.length?'attention_required':'ok',reasons,jobs:queue,scanner:report.scanner,maintenance:report.maintenance};
}
