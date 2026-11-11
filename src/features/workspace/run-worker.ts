import "server-only";
import { and,eq,inArray,sql } from "drizzle-orm";
import { db } from "@/db";
import { calculationRuns } from "@/db/schema";
import { runAuthoritativeServer } from "@/domain/engine";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { assertTariffEvidence } from "@/domain/decision-evidence";
import type { PreviewInputs,PreviewResult } from "@/domain/schema";
import { claimJob,finishJob,jobFence } from "@/lib/jobs/outbox";
import { serverEnv } from "@/lib/config/env";
import { emitTelemetry } from "@/lib/observability/telemetry";
import { requestSolarScience } from "@/lib/services/solar-science";
import { weatherAnnualInputs, weatherMonthlySolar } from "@/domain/weather-annual";
import { runEngineeringReview } from "./run-engineering-review";
export type RunWorkerResult={status:"succeeded"|"already-terminal"|"cancelled"};
export async function processAuthoritativeRun(runId:string):Promise<RunWorkerResult> {
  const database=db(),attemptId=await claimJob('authoritative-run',runId);
  if(!attemptId) return {status:'already-terminal'};
  const fence=jobFence('authoritative-run',runId,attemptId);
  try {
    const rows=await database.select({status:calculationRuns.status,inputs:calculationRuns.inputs,assumptionSetId:calculationRuns.assumptionSetId})
      .from(calculationRuns).where(eq(calculationRuns.id,runId)).limit(1);
    const run=rows[0];
    if(!run || ['succeeded','failed','cancelled'].includes(run.status)) {
      await finishJob('authoritative-run',runId,attemptId,true);return {status:run?.status==='cancelled'?'cancelled':'already-terminal'};
    }
    const started=await database.update(calculationRuns).set({status:'running',startedAt:new Date()})
      .where(and(eq(calculationRuns.id,runId),inArray(calculationRuns.status,['queued','running']),fence)).returning({id:calculationRuns.id});
    if(!started.length) return {status:'cancelled'};
    await database.execute(sql`INSERT INTO calculation_run_events(run_id,sequence,event_type)
      SELECT ${runId}::uuid,GREATEST(2,COALESCE((SELECT max(sequence) FROM calculation_run_events WHERE run_id=${runId}::uuid),0)+1),'running' WHERE ${fence} ON CONFLICT DO NOTHING`);
    let result: ReturnType<typeof runAuthoritativeServer> & {annual:unknown;outlook?:PreviewResult['outlook']};
    // Validation/engine errors are permanent; database/publication errors remain recoverable.
    try {
      assertTariffEvidence(run.inputs as PreviewInputs);
      const inputs = run.inputs as PreviewInputs;
      const solarScience = await requestSolarScience(inputs);
      const monthlySolar = solarScience.status === "available" ? weatherMonthlySolar(inputs, solarScience) : undefined;
      const solarOverride = monthlySolar?.[(inputs.solarResource.month ?? 6) - 1];
      const preview=runAuthoritativeServer(inputs, undefined, solarOverride, monthlySolar);
      const annual=runAnnualSimulation(solarScience.status === "available" ? weatherAnnualInputs(inputs, solarScience) : annualizePreviewInputs(inputs));
      result={...preview,solarScience,annual:{months:annual.months,annual:annual.annual,financial:annual.financial,metadata:annual.metadata},...runEngineeringReview(inputs, preview, annual, solarOverride, monthlySolar)};
      if (solarScience.status !== "available") result.warnings.push({ code:"hourly-weather-unavailable",severity:inputs.solarResource.study ? "warning" : "info",message:solarScience.message });
    } catch {
      await database.execute(sql`WITH done AS (UPDATE calculation_runs SET status='failed',completed_at=now(),failure_code='engine-error',failure_message='Review the inputs and current tariff evidence before retrying.'
        WHERE id=${runId}::uuid AND status='running' AND ${fence} RETURNING id)
        INSERT INTO calculation_run_events(run_id,sequence,event_type) SELECT d.id,GREATEST(3,COALESCE((SELECT max(e.sequence) FROM calculation_run_events e WHERE e.run_id=d.id),0)+1),'failed' FROM done d ON CONFLICT DO NOTHING`);
      await finishJob('authoritative-run',runId,attemptId,true);
      emitTelemetry({event:'run.authoritative.failed',runId});
      return {status:'already-terminal'};
    }
    const stored=await database.select({outputs:calculationRuns.outputs}).from(calculationRuns)
      .where(and(eq(calculationRuns.assumptionSetId,run.assumptionSetId),eq(calculationRuns.authority,'preview'))).limit(1);
    const outlook=(stored[0]?.outputs as {outlook?:PreviewResult['outlook']}|null)?.outlook;
    if(outlook) result.outlook=outlook;
    const completed=await database.execute(sql`WITH done AS (UPDATE calculation_runs SET status='succeeded',outputs=${JSON.stringify(result)}::jsonb,
      warnings=${JSON.stringify(result.warnings)}::jsonb,completed_at=now(),failure_code=NULL,failure_message=NULL
      WHERE id=${runId}::uuid AND status='running' AND ${fence} RETURNING id,scenario_id),
      event AS (INSERT INTO calculation_run_events(run_id,sequence,event_type) SELECT d.id,GREATEST(3,COALESCE((SELECT max(e.sequence) FROM calculation_run_events e WHERE e.run_id=d.id),0)+1),'succeeded' FROM done d ON CONFLICT DO NOTHING),
      report AS (INSERT INTO job_outbox(kind,entity_id,organization_id)
        SELECT 'report-artifact',d.id,s.organization_id FROM done d JOIN scenarios c ON c.id=d.scenario_id JOIN sites s ON s.id=c.site_id
        WHERE ${serverEnv().REPORT_ARTIFACTS_MODE==='blob'} ON CONFLICT(kind,entity_id) DO NOTHING)
      SELECT id FROM done`);
    if(!completed.rows.length) return {status:'cancelled'};
    await finishJob('authoritative-run',runId,attemptId,true);
    emitTelemetry({event:'run.authoritative.succeeded',runId});
    return {status:'succeeded'};
  } catch(error) {await finishJob('authoritative-run',runId,attemptId,false);throw error;}
}
