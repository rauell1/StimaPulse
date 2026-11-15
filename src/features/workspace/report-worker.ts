import "server-only";
import { claimJob, finishJob, jobFence } from "@/lib/jobs/outbox";

import { put, del } from "@/lib/storage/blob-compat";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  calculationRuns,
  generatedReports,
  scenarios,
  sites,
} from "@/db/schema";
import { getRunRecord } from "./run-queries";
import { serverEnv } from "@/lib/config/env";

/** Creates a private, immutable JSON reproducibility artifact for a run. */
export async function processReportArtifact(runId: string): Promise<void> {
  const database = db();
  const attemptId = await claimJob("report-artifact", runId);
  if (!attemptId) return;
  const fence = jobFence("report-artifact", runId, attemptId);
  const owners = await database
    .select({
      organizationId: sites.organizationId,
      requestedBy: calculationRuns.requestedBy,
      status: calculationRuns.status,
    })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .where(eq(calculationRuns.id, runId))
    .limit(1);
  const owner = owners[0];
  if (!owner || owner.status !== "succeeded") {
    throw new Error("A succeeded calculation run is required");
  }

  const existing = await database.select({ status: generatedReports.status }).from(generatedReports)
    .where(and(eq(generatedReports.calculationRunId, runId), eq(generatedReports.format, "json"))).limit(1);
  if (existing[0]?.status === "succeeded") { await finishJob("report-artifact", runId, attemptId, true); return; }

  const run = await getRunRecord(owner.organizationId, runId);
  if (!run) throw new Error("Calculation run record not found");

  await database
    .insert(generatedReports)
    .values({
      organizationId: owner.organizationId,
      calculationRunId: runId,
      format: "json",
      status: "running",
      requestedBy: owner.requestedBy,
    })
    .onConflictDoUpdate({
      target: [generatedReports.calculationRunId, generatedReports.format],
      set: { status: "running", completedAt: null },
      setWhere: fence,
    });

  const env = serverEnv();
  const pathname = `reports/${owner.organizationId}/${runId}/${attemptId}.json`;
  try {
    const blob = await put(
      pathname,
      JSON.stringify({
        exportedAt: new Date().toISOString(),
        exportFormat: "StimaPulse-run-record/1",
        run,
      }),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "application/json",
        token: env.BLOB_READ_WRITE_TOKEN,
      },
    );
    const completed = await database
      .update(generatedReports)
      .set({ status: "succeeded", objectKey: blob.pathname, completedAt: new Date() })
      .where(
        and(
          eq(generatedReports.calculationRunId, runId),
          eq(generatedReports.format, "json"), fence,
        ),
      ).returning({ id: generatedReports.id });
    if (!completed.length) await del(blob.pathname, { token: env.BLOB_READ_WRITE_TOKEN });
    await finishJob("report-artifact", runId, attemptId, true);
  } catch (error) {
    await database
      .update(generatedReports)
      .set({ status: "failed", completedAt: new Date() })
      .where(
        and(
          eq(generatedReports.calculationRunId, runId),
          eq(generatedReports.format, "json"), fence,
        ),
      );
    await finishJob("report-artifact", runId, attemptId, false);
    throw error;
  }
}
