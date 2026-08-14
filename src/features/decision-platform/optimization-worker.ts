import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assumptionSets, optimizationStudies, scenarios } from "@/db/schema";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import { optimizeAnnualSystem, type OptimizationProblem } from "@/domain/optimizer";
import type { PreviewInputs } from "@/domain/schema";

export async function processOptimizationStudy(studyId: string) {
  const database = db();
  const rows = await database.select({
    status: optimizationStudies.status,
    problem: optimizationStudies.problem,
    assumptionData: assumptionSets.data,
  })
    .from(optimizationStudies)
    .innerJoin(scenarios, eq(optimizationStudies.scenarioId, scenarios.id))
    .innerJoin(assumptionSets, eq(scenarios.activeAssumptionSetId, assumptionSets.id))
    .where(eq(optimizationStudies.id, studyId))
    .limit(1);
  const study = rows[0];
  if (!study) throw new Error("Optimization study not found.");
  if (["succeeded", "failed", "cancelled"].includes(study.status)) return { status: "already-terminal" as const };
  await database.update(optimizationStudies).set({ status: "running", updatedAt: new Date() })
    .where(and(eq(optimizationStudies.id, studyId), eq(optimizationStudies.status, "queued")));
  try {
    const previewInputs = (study.assumptionData as { previewInputs?: PreviewInputs }).previewInputs;
    if (!previewInputs) throw new Error("Scenario has no compatible preview inputs.");
    const candidates = optimizeAnnualSystem(
      annualizePreviewInputs(previewInputs),
      study.problem as OptimizationProblem,
    );
    await database.update(optimizationStudies).set({ status: "succeeded", candidates, completedAt: new Date(), updatedAt: new Date() })
      .where(eq(optimizationStudies.id, studyId));
    return { status: "succeeded" as const, candidates: candidates.length };
  } catch (error) {
    await database.update(optimizationStudies).set({ status: "failed", completedAt: new Date(), updatedAt: new Date() })
      .where(eq(optimizationStudies.id, studyId));
    throw error;
  }
}
