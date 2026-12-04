import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { deleteAccount } from "@/features/account-deletion/service";
import { dispatchOutbox } from "@/lib/jobs/outbox";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { runtimeConfig } from "@/lib/config/runtime";
import { finishReconcile, reconcileDecision } from "@/lib/jobs/work-signal";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request: Request) {
  const cronSecret=runtimeConfig().CRON_SECRET;
  if (!cronSecret) return Response.json({error:"Unavailable"},{status:503});
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token || !timingSafeEqual(digest(token), digest(cronSecret))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  // Nothing marked as pending and a full run within the last six hours:
  // answer without touching the database, so Neon can stay suspended.
  const decision=await reconcileDecision();
  if(decision.skip) return Response.json({skipped:true,reason:"no_pending_work"},{status:200});
  try {
    const result=await dispatchOutbox();
    const pending=await db().execute(sql`SELECT auth_user_id,email FROM erasure_requests WHERE phase<>'completed' AND attempts<10 AND (lease_until IS NULL OR lease_until<=now()) ORDER BY created_at LIMIT 1`);
    if(pending.rows[0]?.email) await deleteAccount({authUserId:String(pending.rows[0].auth_user_id),email:String(pending.rows[0].email)});
    await db().execute(sql`DELETE FROM assessment_drafts WHERE updated_at<now()-interval '90 days'`);
    await db().execute(sql`DELETE FROM usage_reservations WHERE created_at<now()-interval '90 days'`);
    await db().execute(sql`DELETE FROM usage_counters WHERE "window"<to_char(now()-interval '90 days','YYYY-MM-DD')`);
    await db().execute(sql`DELETE FROM erasure_requests WHERE phase='completed' AND completed_at<now()-interval '30 days'`);
    await recordHeartbeat("job-dispatcher",result.failed ? "failed":"ok",result);
    const left=await db().execute(sql`SELECT ((SELECT count(*) FROM job_outbox WHERE state IN ('pending','dispatched','running'))
      +(SELECT count(*) FROM erasure_requests WHERE phase<>'completed' AND attempts<10)
      +(SELECT count(*) FROM calculation_runs WHERE status IN ('queued','running'))
      +(SELECT count(*) FROM optimization_studies WHERE status IN ('queued','running')))::int AS remaining`);
    await finishReconcile(decision.token,Number(left.rows[0]?.remaining ?? 1));
    return Response.json({...result,reason:decision.reason},{status:result.failed?503:200});
  } catch {
    await recordHeartbeat("job-dispatcher","failed",{});
    return Response.json({error:"Reconciliation failed"},{status:503});
  }
}
