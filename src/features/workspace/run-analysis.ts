import "server-only";
import { reserveAiBudget,settleAiBudget } from "@/lib/security/ai-budget";
import { eq } from "drizzle-orm";
import { generateText } from "ai";
import { db } from "@/db";
import { calculationRuns } from "@/db/schema";
import { recordAiResponse } from "@/lib/ai/usage-evidence";
import { heavyModelName, resolveHeavyModel } from "@/lib/ai/nvidia";
import { logger } from "@/lib/observability/logger";
import type { RunRecord } from "./run-queries";

/**
 * Returns the cached deep-analysis text for a run, computing and persisting
 * it once via the heavier model (resolveHeavyModel) if it hasn't been
 * computed yet. This runs at most once per run: the chat route reads
 * run.aiAnalysis on every later message instead of re-invoking the heavy
 * model, so per-message latency stays on the light model alone.
 */
export async function getOrCreateRunAnalysis(run: RunRecord, organizationId:string): Promise<string | null> {
  if (run.aiAnalysis) return run.aiAnalysis;
  if (!run.outputs) return null;

  try {
    const prompt=JSON.stringify({runId:run.id,authority:run.authority,site:run.siteName,scenario:run.scenarioName,inputs:run.inputs,financial:run.outputs.financial,warnings:run.outputs.warnings,engine:`${run.engineName} ${run.engineVersion}`});
    if(new TextEncoder().encode(prompt).byteLength>100_000) throw new Error("Analysis context exceeds limit");
    const reservation=await reserveAiBudget(organizationId,new TextEncoder().encode(prompt).byteLength,1500);
    const { text,usage,response } = await generateText({
      model: resolveHeavyModel(),
      system: "detailed thinking off\n\nYou are an energy systems analyst producing a deep-dive briefing on one StimaPulse calculation run, for a faster assistant model to read and summarize for the end user later. Identify the notable patterns, risks and trade-offs in the dispatch and financial results, cross-referencing the inputs and warnings. Be specific and reference actual numbers from the data. Do not address the user directly and do not invent any data not present in the input.",
      prompt,
      maxRetries:0,
      abortSignal:AbortSignal.timeout(60_000),
      maxOutputTokens: 1_500,
    });

    const model = response.modelId || heavyModelName();
    await recordAiResponse({ configuredModel: heavyModelName(), actualModel: model, workload: "heavy", usage });
    await settleAiBudget(reservation,usage);
    await db()
      .update(calculationRuns)
      .set({ aiAnalysis: text, aiAnalysisModel: model, aiAnalyzedAt: new Date() })
      .where(eq(calculationRuns.id, run.id));

    return text;
  } catch (error) {
    logger.error("run analysis generation failed", { reason: error instanceof Error ? error.message : "unknown" });
    return null;
  }
}
