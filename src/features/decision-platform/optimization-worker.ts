import "server-only";
import { and,eq,inArray,sql } from "drizzle-orm";
import { db } from "@/db";
import { optimizationStudies } from "@/db/schema";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { optimizeAnnualSystem,type OptimizationProblem } from "@/domain/optimizer";
import { assertTariffEvidence } from "@/domain/decision-evidence";
import { readOptimizationSnapshot } from "./optimization-snapshot";
import { claimJob,finishJob,jobFence } from "@/lib/jobs/outbox";
export async function processOptimizationStudy(studyId:string) {
  const database=db(),attemptId=await claimJob('optimization-study',studyId);
  if(!attemptId) return {status:'already-terminal' as const};
  const fence=jobFence('optimization-study',studyId,attemptId);
  try {
    const [study]=await database.select({status:optimizationStudies.status,problem:optimizationStudies.problem,organizationId:optimizationStudies.organizationId,requestedBy:optimizationStudies.requestedBy})
      .from(optimizationStudies).where(eq(optimizationStudies.id,studyId)).limit(1);
    if(!study || ['succeeded','failed','cancelled'].includes(study.status)) {await finishJob('optimization-study',studyId,attemptId,true);return {status:'already-terminal' as const};}
    const started=await database.update(optimizationStudies).set({status:'running',updatedAt:new Date()})
      .where(and(eq(optimizationStudies.id,studyId),inArray(optimizationStudies.status,['queued','running']),fence)).returning({id:optimizationStudies.id});
    if(!started.length) return {status:'already-terminal' as const};
    const audit=(action:string)=>sql`INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type,subject_id)
      SELECT ${study.organizationId}::uuid,${study.requestedBy},${action},'optimization_study',${studyId}::uuid WHERE ${fence}`;
    await database.execute(audit('optimization.start'));
    let candidates:ReturnType<typeof optimizeAnnualSystem>;
    try {
      const problem=readOptimizationSnapshot(study.problem);assertTariffEvidence(problem.execution.inputs);
      candidates=optimizeAnnualSystem(annualizePreviewInputs(problem.execution.inputs),problem as OptimizationProblem);
    } catch(error) {
      await database.batch([
        database.update(optimizationStudies).set({status:'failed',completedAt:new Date(),updatedAt:new Date()}).where(and(eq(optimizationStudies.id,studyId),fence)),
        database.execute(audit('optimization.fail'))
      ]);
      await finishJob('optimization-study',studyId,attemptId,true);
      throw error;
    }
    const completed=await database.execute(sql`WITH done AS (UPDATE optimization_studies SET status='succeeded',candidates=${JSON.stringify(candidates)}::jsonb,
      completed_at=now(),updated_at=now() WHERE id=${studyId}::uuid AND status='running' AND ${fence} RETURNING id),
      audit AS (INSERT INTO audit_events(organization_id,auth_user_id,action,subject_type,subject_id)
        SELECT ${study.organizationId}::uuid,${study.requestedBy},'optimization.succeed','optimization_study',id FROM done)
      SELECT id FROM done`);
    if(!completed.rows.length) return {status:'already-terminal' as const};
    await finishJob('optimization-study',studyId,attemptId,true);
    return {status:'succeeded' as const,candidates:candidates.length};
  } catch(error) {await finishJob('optimization-study',studyId,attemptId,false);throw error;}
}
