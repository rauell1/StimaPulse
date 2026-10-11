import { retryableJob } from "@/lib/jobs/retry-eligibility";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { assertPrivileged, PrivilegedAccessError } from "@/lib/privileged-access";
import { db } from "@/db";
import { z } from "zod";
import { readBoundedText } from "@/lib/security/request-body";
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'Invalid request origin'},{status:403});
  const {data:session}=await auth.getSession();
  try { await assertPrivileged(session,'job.retry'); }
  catch(error) { return Response.json({error:error instanceof PrivilegedAccessError && error.reason==='reauthentication_required' ? error.message : 'Not found'},{status:403}); }
  let id: string;
  try { id=z.object({id:z.string().uuid()}).parse(JSON.parse(await readBoundedText(request,1024))).id; }
  catch { return Response.json({error:'Invalid request'},{status:400}); }
  const result=await db().execute(sql`WITH retried AS (
    UPDATE job_outbox j SET state='pending',attempts=0,attempt_id=NULL,lease_until=NULL,dispatch_lease_until=NULL,next_attempt_at=now(),updated_at=now()
    WHERE j.id=${id}::uuid AND j.state='failed' AND ${retryableJob()} AND EXISTS(SELECT 1 FROM organizations o WHERE o.id=j.organization_id AND o.deleted_at IS NULL)
    RETURNING entity_id,kind
  ), runs AS (UPDATE calculation_runs r SET status='queued',completed_at=NULL,failure_code=NULL,failure_message=NULL
    FROM retried t WHERE t.kind='authoritative-run' AND r.id=t.entity_id AND r.status='failed' RETURNING r.id),
  run_events AS (INSERT INTO calculation_run_events(run_id,sequence,event_type)
    SELECT r.id,GREATEST(100,COALESCE((SELECT max(e.sequence) FROM calculation_run_events e WHERE e.run_id=r.id),0)+1),'retry-requested'
    FROM runs r),
  studies AS (UPDATE optimization_studies s SET status='queued',completed_at=NULL,updated_at=now() FROM retried t WHERE t.kind='optimization-study' AND s.id=t.entity_id AND s.status='failed'),
  audit AS (INSERT INTO platform_audit_events(auth_user_id,action,metadata)
    SELECT ${session!.user.id},'job.retry',jsonb_build_object('jobId',${id}::text) FROM retried RETURNING id)
  SELECT id FROM audit`);
  return Response.json({retried:result.rows.length>0},{status:result.rows.length?200:409});
}
