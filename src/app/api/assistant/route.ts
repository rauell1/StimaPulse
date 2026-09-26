import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { getOrCreateRunAnalysis } from "@/features/workspace/run-analysis";
import { logger } from "@/lib/observability/logger";
import { resolveModel } from "@/lib/ai/nvidia";
import { sanitizeDashesTransform } from "@/lib/ai/sanitize";
import {
  apiRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const partSchema = z.object({
  type: z.string(),
  text: z.string().optional(),
}).passthrough();

const messageSchema = z.object({
  id: z.string().max(200).optional(),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(partSchema).optional(),
  content: z.string().optional(),
}).passthrough();

const requestSchema = z.object({
  messages: z.array(messageSchema).min(1).max(50),
  runId: z.string().uuid().optional(),
  preview: z.object({
    authority: z.literal("preview"),
    solarKwh: z.number().nonnegative(),
    demandKwh: z.number().nonnegative(),
    gridImportKwh: z.number().nonnegative(),
    batteryThroughputKwh: z.number().nonnegative(),
    renewablePct: z.number().min(0).max(100).nullable(),
    selfConsumptionPct: z.number().min(0).max(100).nullable(),
    curtailedKwh: z.number().nonnegative(),
    unservedKwh: z.number().nonnegative(),
    pvKwp: z.number().nonnegative(),
    batteryKwh: z.number().nonnegative(),
    inverterKw: z.number().nonnegative(),
    warnings: z.array(z.string().max(500)).max(20),
  }).optional(),
}).refine((value) => !(value.runId && value.preview), { message: "Choose a run or preview context" });

function runContext(run: NonNullable<Awaited<ReturnType<typeof getRunRecord>>>, analysis: string | null): string {
  if (!run.outputs) return "The selected calculation has no completed outputs.";
  // We explicitly EXCLUDE the `dispatch` array here. It contains 8760 hourly data points 
  // which causes a 400 Context Limit Exceeded error on NVIDIA's Llama 3.1 70B API.
  return JSON.stringify({
    runId: run.id,
    authority: run.authority,
    site: run.siteName,
    scenario: run.scenarioName,
    inputs: run.inputs,
    financial: run.outputs.financial,
    warnings: run.outputs.warnings,
    engine: `${run.engineName} ${run.engineVersion}`,
    priorDeepAnalysis: analysis,
  });
}

export async function POST(request: Request): Promise<Response> {
  const context = await getWorkspaceContext();
  if (!context?.organization) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const ip = getClientIp(request.headers);
  const decision = await apiRateLimiter.check(
    rateLimitKey("assistant", context.authUserId || ip),
  );
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) {
    return tooManyRequestsResponse(decision, "Too many assistant requests. Please wait a moment.");
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid assistant request" }, { status: 400 });

  let selectedRun = parsed.data.preview
    ? `Non-authoritative planning preview. Explain it as an estimate and never call it measured, forecast or decision-grade data: ${JSON.stringify(parsed.data.preview)}`
    : "No calculation run was selected. Do not provide numerical sizing or performance claims.";
  if (parsed.data.runId) {
    const run = await getRunRecord(context.organization.id, parsed.data.runId);
    if (!run) return Response.json({ error: "Calculation run not found" }, { status: 404 });
    // Since we upgraded the chat model to Llama 3.1 70B (128k context), we no longer 
    // need to pre-compute a "deep analysis briefing" using the heavy model. 
    // The chat model can instantly read the raw JSON itself, saving 15 seconds of latency.
    selectedRun = runContext(run, null);
  }

  try {
    const result = streamText({
      // Resilient NVIDIA client: falls back across models, and degrades to the 
      // gateway model when NVIDIA is unconfigured. SDK handles transient retries.
      model: resolveModel(),
      experimental_transform: sanitizeDashesTransform(),
      // We switched from Nemotron to Llama 3.1 70B to leverage its 128k context window,
      // avoiding the prompt overflow crashes caused by injecting massive calculation outputs.
      system: `You are the StimaPulse energy assistant for solar, battery storage and electric mobility. Today's date is ${new Date().toISOString().slice(0, 10)}. Be practical, calm and concise: answer in a few short sentences or tight bullet points, and never use em or en dashes, only plain hyphens. Answer the question directly. Do not narrate your plan or reasoning process before answering (no "I'll structure my answer as...\" or similar); just give the final answer. Never invent tariffs, weather, emissions factors, equipment specifications, standards or calculation results. The validated StimaPulse engine and persisted runs are the only authority for numbers. Explain the supplied run faithfully and call out preview authority, warnings and assumptions. For questions requiring current regulations, manufacturer data or local standards, say that a sourced document is required. Do not claim to be a licensed engineer and recommend professional design review before procurement or installation. Selected run context: ${selectedRun}`,
      messages: await convertToModelMessages(parsed.data.messages as UIMessage[]),
      maxOutputTokens: 1_500,
      onFinish: async ({ finishReason, usage }) => {
        if (finishReason !== "stop") {
          logger.warn("assistant generation ended early", { finishReason, outputTokens: usage.outputTokens });
        }
        try {
          const { db } = await import("@/db");
          const { apiUsage } = await import("@/db/schema");
          
          await db().insert(apiUsage).values({
            model: process.env.NVIDIA_DOCUMENT_MODEL || "meta/llama-3.1-70b-instruct",
            promptTokens: (usage as any).promptTokens ?? 0,
            completionTokens: (usage as any).completionTokens ?? 0,
            totalTokens: (usage as any).totalTokens ?? 0,
          });
        } catch (err) {
          logger.error("Failed to log API usage", { error: err });
        }
      },
    });
    return result.toUIMessageStreamResponse();
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error("assistant generation failed", { reason: errorMessage, stack: error instanceof Error ? error.stack : undefined });

    // Determine a user-friendly reason
    let friendlyMessage = "The AI assistant is temporarily unavailable. Please try again in a moment.";
    if (errorMessage.includes("401") || errorMessage.includes("Unauthorized") || errorMessage.includes("API key")) {
      friendlyMessage = "The AI service API key is not configured correctly. Please contact the workspace admin.";
    } else if (errorMessage.includes("429") || errorMessage.includes("rate limit") || errorMessage.includes("Too Many")) {
      friendlyMessage = "The AI service rate limit has been reached. Please wait a moment and try again.";
    } else if (errorMessage.includes("NVIDIA_API_KEY") || errorMessage.includes("gateway") || errorMessage.includes("AI_GATEWAY")) {
      friendlyMessage = "The AI model is not configured. Please set NVIDIA_API_KEY in your environment variables.";
    } else if (errorMessage.includes("timeout") || errorMessage.includes("ECONNRESET") || errorMessage.includes("ETIMEDOUT")) {
      friendlyMessage = "The AI service timed out. Please try again.";
    }

    // Return as a streaming error response so the client receives a readable message
    return Response.json({ error: friendlyMessage }, { status: 503 });
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const { text } = await import("ai").then(ai => ai.generateText({
      model: resolveModel(),
      prompt: "Reply with the word OK",
      maxOutputTokens: 10,
    }));
    return new Response(`AI Model Test Successful: ${text}`, { status: 200 });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : "";
    return new Response(`AI Model Test FAILED:\n\nMessage: ${errorMessage}\n\nStack:\n${stack}\n\nCheck your NVIDIA_API_KEY and model names.`, { status: 200 });
  }
}
