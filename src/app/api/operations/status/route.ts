import { createHash,timingSafeEqual } from "node:crypto";
import { loadOperationsStatus } from "@/lib/operations/jobs";
import { runtimeConfig } from "@/lib/config/runtime";
export const dynamic="force-dynamic";
export const maxDuration=10;
const json=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request: Request) {
  const config=runtimeConfig();
  const token=config.OPERATIONS_MONITOR_TOKEN ?? config.CRON_SECRET;
  if(!token || token.length<16) return json({status:"unavailable"},503);
  const digest=(v:string)=>createHash('sha256').update(v).digest();
  const header=request.headers.get('authorization');
  if(!header?.startsWith('Bearer ') || !timingSafeEqual(digest(header.slice(7)),digest(token))) return json({error:"Unauthorized"},401);
  try { const report=await loadOperationsStatus(); return json({...report,
    scannerAvailability:"Worker heartbeats establish liveness; an empty queue does not prove the worker is online.",runbook:"docs/RECOVERY_AND_OPERATIONS.md"},report.status==='ok'?200:503); }
  catch { return json({status:'unavailable',action:'Check database connectivity and deployment migrations.'},503); }
}
