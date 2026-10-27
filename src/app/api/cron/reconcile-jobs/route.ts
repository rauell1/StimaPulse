import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { deleteAccount } from "@/features/account-deletion/service";
import { dispatchOutbox } from "@/lib/jobs/outbox";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { runtimeConfig } from "@/lib/config/runtime";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request: Request) {
  const cronSecret=runtimeConfig().CRON_SECRET;
  if (!cronSecret) return Response.json({error:"Unavailable"},{status:503});
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token || !timingSafeEqual(digest(token), digest(cronSecret))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result=await dispatchOutbox();
    const pending=await db().execute(sql`SELECT auth_user_id,email FROM erasure_requests WHERE phase<>'completed' AND attempts<10 AND (lease_until IS NULL OR lease_until<=now()) ORDER BY created_at LIMIT 1`);
    if(pending.rows[0]?.email) await deleteAccount({authUserId:String(pending.rows[0].auth_user_id),email:String(pending.rows[0].email)});
    await db().execute(sql`DELETE FROM assessment_drafts WHERE updated_at<now()-interval '90 days'`);
    await db().execute(sql`DELETE FROM usage_reservations WHERE created_at<now()-interval '90 days'`);
    await db().execute(sql`DELETE FROM usage_counters WHERE "window"<to_char(now()-interval '90 days','YYYY-MM-DD')`);
    await db().execute(sql`DELETE FROM erasure_requests WHERE phase='completed' AND completed_at<now()-interval '30 days'`);
    await recordHeartbeat("job-dispatcher",result.failed ? "failed":"ok",result);
    return Response.json(result,{status:result.failed?503:200});
  } catch {
    await recordHeartbeat("job-dispatcher","failed",{});
    return Response.json({error:"Reconciliation failed"},{status:503});
  }
}
