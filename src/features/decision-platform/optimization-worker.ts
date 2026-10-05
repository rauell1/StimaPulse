import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditEvents, optimizationStudies } from "@/db/schema";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { optimizeAnnualSystem, type OptimizationProblem } from "@/domain/optimizer";
import { readOptimizationSnapshot } from "./optimization-snapshot";

/**
 * Executes an optimization study, tracing each lifecycle transition to the
 * audit trail (optimization.start / .succeed / .fail). The requester's
 * authUserId (from the study row) stands in as the actor for transitions
 * the background job performs on their behalf.
 */
export async function processOptimizationStudy(studyId: string) {
  const database = db();
  const rows = await database.select({
    status: optimizationStudies.status,
    problem: optimizationStudies.problem,
    organizationId: optimizationStudies.organizationId,
    requestedBy: optimizationStudies.requestedBy,
  })
    .from(optimizationStudies)
    .where(eq(optimizationStudies.id, studyId))
    .limit(1);
  const study = rows[0];
  if (!study) throw new Error("Optimization study not found.");
  if (["succeeded", "failed", "cancelled"].includes(study.status)) return { status: "already-terminal" as const };

  const audit = (action: string) =>
    database.insert(auditEvents).values({
      organizationId: study.organizationId,
      authUserId: study.requestedBy,
      action,
      subjectType: "optimization_study",
      subjectId: studyId,
      metadata: {},
    });

  const claim = await database.update(optimizationStudies).set({ status: "running", updatedAt: new Date() })
    .where(and(eq(optimizationStudies.id, studyId), eq(optimizationStudies.status, "queued"))).returning({ id: optimizationStudies.id });
  if (!claim.length) return { status: "already-terminal" as const };
  try {
    await audit("optimization.start");
    const problem = readOptimizationSnapshot(study.problem);
    const previewInputs = problem.execution.inputs;
    const candidates = optimizeAnnualSystem(
      annualizePreviewInputs(previewInputs),
      problem as OptimizationProblem,
    );
    await database.batch([
      database.update(optimizationStudies).set({ status: "succeeded", candidates, completedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(optimizationStudies.id, studyId), eq(optimizationStudies.status, "running"))),
      audit("optimization.succeed"),
    ]);
    return { status: "succeeded" as const, candidates: candidates.length };
  } catch (error) {
    await database.batch([
      database.update(optimizationStudies).set({ status: "failed", completedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(optimizationStudies.id, studyId), eq(optimizationStudies.status, "running"))),
      audit("optimization.fail"),
    ]);
    throw error;
  }
}
