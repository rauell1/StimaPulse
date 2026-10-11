import "server-only";
import { db } from "@/db";
import { apiUsage } from "@/db/schema";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { logger } from "@/lib/observability/logger";
import type { HeartbeatRow } from "@/lib/operations/heartbeat";

export const AI_ASSISTANT_COMPONENT = "nvidia-assistant";
const freshnessMs = 24 * 60 * 60 * 1000;
type Usage = { inputTokens?: number; outputTokens?: number; totalTokens?: number };
const count = (n: number | undefined) => Number.isSafeInteger(n) && n! >= 0 ? n : undefined;
export function reportedUsage(usage: Usage) {
  const input = count(usage.inputTokens), output = count(usage.outputTokens);
  const total = count(usage.totalTokens) ?? (input !== undefined && output !== undefined ? input + output : undefined);
  return { promptTokens: input === undefined ? "Not reported" : String(input), completionTokens: output === undefined ? "Not reported" : String(output), totalTokens: total === undefined ? "Not reported" : String(total) };
}

/** No prompts, generated answers, provider bodies or credentials are stored here. */
export async function recordAiResponse(input: { configuredModel: string; actualModel?: string; binding?: string; workload?: "assistant" | "document" | "heavy"; usage: Usage }) {
  const model = input.actualModel?.trim().slice(0, 200) || input.configuredModel;
  await recordHeartbeat(input.workload && input.workload !== "assistant" ? `nvidia-${input.workload}` : AI_ASSISTANT_COMPONENT, "ok", { binding: input.binding, configuredModel: input.configuredModel, actualModel: model });
  try {
    await db().insert(apiUsage).values({ model, ...reportedUsage(input.usage) });
  } catch {
    logger.warn("AI usage logging failed", { component: AI_ASSISTANT_COMPONENT });
  }
}
export function recordAiFailure(binding: string, code: string) {
  return recordHeartbeat(AI_ASSISTANT_COMPONENT, "error", { binding, code });
}
export function assistantProviderHealth(rows: HeartbeatRow[], binding: string, model: string, now = Date.now()) {
  const row = rows.find(r => r.component === AI_ASSISTANT_COMPONENT && r.details.binding === binding);
  if (!row) return { name: "NVIDIA AI assistant", status: "warning", details: `Selected model: ${model}. Send a dashboard message to verify the current configuration.` };
  const age = now - row.lastSeenAt.getTime();
  if (age < 0 || age > freshnessMs) return { name: "NVIDIA AI assistant", status: "warning", details: `Selected model: ${model}. Last check ${row.lastSeenAt.toISOString()} is stale; send a message to verify again.` };
  if (row.status !== "ok") return { name: "NVIDIA AI assistant", status: "error", details: `Selected model: ${model}. Latest request failed (${String(row.details.code ?? "assistant_unavailable")}). Checked ${row.lastSeenAt.toISOString()}.` };
  return { name: "NVIDIA AI assistant", status: "ok", details: `NVIDIA returned a successful response using ${String(row.details.actualModel ?? model)}. Verified ${row.lastSeenAt.toISOString()}. Evidence remains current for 24 hours.` };
}
