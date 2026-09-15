import "server-only";
import { eq } from "drizzle-orm";
import { generateText } from "ai";
import { db } from "@/db";
import { calculationRuns } from "@/db/schema";
import { resolveHeavyModel } from "@/lib/ai/nvidia";
import { logger } from "@/lib/observability/logger";
import type { RunRecord } from "./run-queries";

const HEAVY_MODEL_ID = "meta/llama-3.2-90b-vision-instruct";

/**
 * Returns the cached deep-analysis text for a run, computing and persisting
 * it once via the heavier model (resolveHeavyModel) if it hasn't been
 * computed yet. This runs at most once per run: the chat route reads
 * run.aiAnalysis on every later message instead of re-invoking the heavy
 * model, so per-message latency stays on the light model alone.
 */
export async function getOrCreateRunAnalysis(run: RunRecord): Promise<string | null> {
  if (run.aiAnalysis) return run.aiAnalysis;
  if (!run.outputs) return null;

  try {
    const { text } = await generateText({
      model: resolveHeavyModel(),
      system: "detailed thinking off\n\nYou are an energy systems analyst producing a deep-dive briefing on one SafariCharge calculation run, for a faster assistant model to read and summarize for the end user later. Identify the notable patterns, risks and trade-offs in the dispatch and financial results, cross-referencing the inputs and warnings. Be specific and reference actual numbers from the data. Do not address the user directly and do not invent any data not present in the input.",
      prompt: JSON.stringify({
        runId: run.id,
        authority: run.authority,
        site: run.siteName,
        scenario: run.scenarioName,
        inputs: run.inputs,
        dispatch: run.outputs?.dispatch,
        financial: run.outputs?.financial,
        warnings: run.outputs?.warnings,
        engine: `${run.engineName} ${run.engineVersion}`,
      }),
      maxOutputTokens: 1_500,
    });

    await db()
      .update(calculationRuns)
      .set({ aiAnalysis: text, aiAnalysisModel: HEAVY_MODEL_ID, aiAnalyzedAt: new Date() })
      .where(eq(calculationRuns.id, run.id));

    return text;
  } catch (error) {
    logger.error("run analysis generation failed", { reason: error instanceof Error ? error.message : "unknown" });
    return null;
  }
}
