import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { calculationRunEvents, calculationRuns } from "@/db/schema";
import { runAuthoritativeServer } from "@/domain/engine";
import { runAnnualSimulation } from "@/domain/annual-engine";
import { annualizePreviewInputs } from "@/domain/annualize-preview";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { logger } from "@/lib/observability/logger";
import { emitTelemetry } from "@/lib/observability/telemetry";
import { dispatchReportArtifact } from "@/lib/jobs/report-artifacts";

export type RunWorkerResult =
  | { status: "succeeded" }
  | { status: "already-terminal" }
  | { status: "cancelled" };

/**
 * Idempotent worker body for an authoritative run.
 *
 * QStash can deliver a message more than once. The run row is therefore the
 * source of truth, terminal states are immutable, and event inserts use their
 * `(run_id, sequence)` uniqueness constraint as the deduplication boundary.
 */
export async function processAuthoritativeRun(
  runId: string,
): Promise<RunWorkerResult> {
  const database = db();
  const rows = await database
    .select({
      status: calculationRuns.status,
      inputs: calculationRuns.inputs,
      assumptionSetId: calculationRuns.assumptionSetId,
    })
    .from(calculationRuns)
    .where(eq(calculationRuns.id, runId))
    .limit(1);
  const run = rows[0];
  if (!run) throw new Error("Calculation run not found");
  if (run.status === "cancelled") return { status: "cancelled" };
  if (run.status === "succeeded" || run.status === "failed") {
    return { status: "already-terminal" };
  }

  await database.batch([
    database
      .update(calculationRuns)
      .set({ status: "running", startedAt: new Date() })
      .where(
        and(
          eq(calculationRuns.id, runId),
          eq(calculationRuns.status, "queued"),
        ),
      ),
    database
      .insert(calculationRunEvents)
      .values({ runId, sequence: 2, eventType: "running" })
      .onConflictDoNothing(),
  ]);

  try {
    const result = runAuthoritativeServer(run.inputs as PreviewInputs);
    const annualResult = runAnnualSimulation(annualizePreviewInputs(run.inputs));
    const annual = {
      months: annualResult.months,
      annual: annualResult.annual,
      financial: annualResult.financial,
      metadata: annualResult.metadata,
    };
    const storedPreview = await database
      .select({ outputs: calculationRuns.outputs })
      .from(calculationRuns)
      .where(and(eq(calculationRuns.assumptionSetId, run.assumptionSetId), eq(calculationRuns.authority, "preview")))
      .limit(1);
    const outlook = (storedPreview[0]?.outputs as { outlook?: PreviewResult["outlook"] } | null)?.outlook;
    const persistedResult = outlook ? { ...result, outlook, annual } : { ...result, annual };
    const completed = await database
      .update(calculationRuns)
      .set({
        status: "succeeded",
        outputs: persistedResult,
        warnings: persistedResult.warnings,
        completedAt: new Date(),
        failureCode: null,
        failureMessage: null,
      })
      .where(
        and(
          eq(calculationRuns.id, runId),
          eq(calculationRuns.status, "running"),
        ),
      )
      .returning({ id: calculationRuns.id });
    if (completed.length === 0) return { status: "cancelled" };
    await database
      .insert(calculationRunEvents)
      .values({ runId, sequence: 3, eventType: "succeeded" })
      .onConflictDoNothing();
    emitTelemetry({ event: "run.authoritative.succeeded", runId });
    await dispatchReportArtifact(runId).catch((error) => {
      logger.error("report artifact dispatch failed", {
        runId,
        reason: error instanceof Error ? error.message : "unknown",
      });
    });
    return { status: "succeeded" };
  } catch (error) {
    logger.error("authoritative run worker failed", {
      runId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    const failed = await database
      .update(calculationRuns)
      .set({
        status: "failed",
        failureCode: "engine-error",
        failureMessage: "The calculation could not be completed with these inputs.",
        completedAt: new Date(),
      })
      .where(
        and(
          eq(calculationRuns.id, runId),
          eq(calculationRuns.status, "running"),
        ),
      )
      .returning({ id: calculationRuns.id });
    if (failed.length > 0) {
      await database
        .insert(calculationRunEvents)
        .values({ runId, sequence: 3, eventType: "failed" })
        .onConflictDoNothing();
      emitTelemetry({ event: "run.authoritative.failed", runId });
    }
    throw error;
  }
}
