import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { logger } from "@/lib/observability/logger";
import { serverEnv } from "@/lib/config/env";

export const runtime = "nodejs";

const messageSchema = z.object({
  id: z.string().max(200),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.literal("text"), text: z.string().max(2_000) })).max(12),
});

const requestSchema = z.object({
  messages: z.array(messageSchema).max(20),
  runId: z.string().uuid().optional(),
});

function runContext(run: NonNullable<Awaited<ReturnType<typeof getRunRecord>>>): string {
  if (!run.outputs) return "The selected calculation has no completed outputs.";
  return JSON.stringify({
    runId: run.id,
    authority: run.authority,
    site: run.siteName,
    scenario: run.scenarioName,
    inputs: run.inputs,
    dispatch: run.outputs.dispatch,
    financial: run.outputs.financial,
    warnings: run.outputs.warnings,
    engine: `${run.engineName} ${run.engineVersion}`,
  });
}

export async function POST(request: Request): Promise<Response> {
  const context = await getWorkspaceContext();
  if (!context?.organization) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid assistant request" }, { status: 400 });

  let selectedRun = "No calculation run was selected. Do not provide numerical sizing or performance claims.";
  if (parsed.data.runId) {
    const run = await getRunRecord(context.organization.id, parsed.data.runId);
    if (!run) return Response.json({ error: "Calculation run not found" }, { status: 404 });
    selectedRun = runContext(run);
  }

  try {
    const result = streamText({
      model: serverEnv().AI_MODEL,
      system: `You are the SafariCharge energy assistant for solar, battery storage and electric mobility. Be practical, calm and concise. Never invent tariffs, weather, emissions factors, equipment specifications, standards or calculation results. The validated SafariCharge engine and persisted runs are the only authority for numbers. Explain the supplied run faithfully and call out preview authority, warnings and assumptions. For questions requiring current regulations, manufacturer data or local standards, say that a sourced document is required. Do not claim to be a licensed engineer and recommend professional design review before procurement or installation. Selected run context: ${selectedRun}`,
      messages: await convertToModelMessages(parsed.data.messages as UIMessage[]),
      maxOutputTokens: 1_500,
    });
    return result.toUIMessageStreamResponse();
  } catch (error) {
    logger.error("assistant generation failed", { reason: error instanceof Error ? error.message : "unknown" });
    return Response.json({ error: "The assistant is not configured or temporarily unavailable." }, { status: 503 });
  }
}
