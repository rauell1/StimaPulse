import { createHash } from "node:crypto";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { type LanguageModel } from "ai";
import { serverEnv } from "@/lib/config/env";

const DEFAULT_AI_BASE_URL = "https://integrate.api.nvidia.com/v1";

function aiBaseUrl(): string {
  return process.env.AI_BASE_URL?.trim() || process.env.NVIDIA_BASE_URL?.trim() || DEFAULT_AI_BASE_URL;
}

/** Splits raw NVIDIA_API_KEY string (comma, newline, semicolon, or space separated) into clean unique keys. */
export function parseKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  const items = raw
    .split(/[\n,;\s]+/)
    .map((key) => key.trim().replace(/^["']|["']$/g, ""))
    .filter((key) => key.length > 0);
  return Array.from(new Set(items));
}

/**
 * Resolves the assistant model, using the chat workload when configured.
 *
 * Fails closed if neither NVIDIA credential is configured; no automatic failover.
 */
export function resolveModel(): LanguageModel {
  const env = serverEnv();
  
  // Preserve document-only installations without overriding a dedicated chat key.
  const docKeys = parseKeys(env.NVIDIA_DOCUMENT_API_KEY);
  if (parseKeys(env.NVIDIA_API_KEY).length === 0 && docKeys.length > 0 && env.NVIDIA_DOCUMENT_BASE_URL && env.NVIDIA_DOCUMENT_MODEL) {
    const provider = createOpenAICompatible({
      name: "nvidia-assistant",
      baseURL: env.NVIDIA_DOCUMENT_BASE_URL,
      apiKey: docKeys[0],
      includeUsage: true,
    });
    return provider(env.NVIDIA_DOCUMENT_MODEL);
  }

  const keys = parseKeys(env.NVIDIA_API_KEY);
  if (keys.length === 0) {
    throw new Error("NVIDIA_API_KEY is required; paid gateway fallback is disabled.");
  }
  const provider = createOpenAICompatible({
    name: "nvidia",
    baseURL: aiBaseUrl(),
    apiKey: keys[0],
    includeUsage: true,
  });
  return provider(env.NVIDIA_CHAT_MODEL ?? "meta/llama-3.2-11b-vision-instruct");
}

/** Stable identifier recorded with assistant usage for the model actually selected. */
export function assistantModelName(): string {
  const env = serverEnv();
  return parseKeys(env.NVIDIA_API_KEY).length === 0 && parseKeys(env.NVIDIA_DOCUMENT_API_KEY).length > 0
    ? env.NVIDIA_DOCUMENT_MODEL
    : (env.NVIDIA_CHAT_MODEL ?? "meta/llama-3.2-11b-vision-instruct");
}

/**
 * Resolves the heavier model used for one-time, per-run analysis.
 * Uses NVIDIA_HEAVY_API_KEY when set, falls back to NVIDIA_API_KEY, 
 * and fails closed if neither is configured.
 */
export function resolveHeavyModel(): LanguageModel {
  const env = serverEnv();
  const keys = parseKeys(env.NVIDIA_HEAVY_API_KEY ?? env.NVIDIA_API_KEY);
  if (keys.length === 0) {
    throw new Error("NVIDIA_API_KEY is required; paid gateway fallback is disabled.");
  }
  const provider = createOpenAICompatible({
    name: "nvidia-heavy",
    baseURL: aiBaseUrl(),
    apiKey: keys[0],
    includeUsage: true,
  });
  return provider(env.NVIDIA_HEAVY_MODEL ?? "meta/llama-3.2-90b-vision-instruct");
}

/** Uses only the document workload's dedicated NVIDIA configuration. */
export function resolveDocumentModel(): LanguageModel {
  const env = serverEnv();
  const apiKey = parseKeys(env.NVIDIA_DOCUMENT_API_KEY)[0];
  if (!apiKey) throw new Error("NVIDIA_DOCUMENT_API_KEY is required for document extraction");
  const provider = createOpenAICompatible({
    name: "nvidia-document",
    baseURL: env.NVIDIA_DOCUMENT_BASE_URL,
    apiKey,
    includeUsage: true,
  });
  return provider(env.NVIDIA_DOCUMENT_MODEL);
}

/** Bind health evidence to the current model, endpoint and credential without storing secrets. */
export function assistantBindingSignature(): string {
  const env = serverEnv();
  const chatKey = parseKeys(env.NVIDIA_API_KEY)[0];
  const key = chatKey ?? parseKeys(env.NVIDIA_DOCUMENT_API_KEY)[0] ?? "";
  const base = chatKey ? aiBaseUrl() : env.NVIDIA_DOCUMENT_BASE_URL;
  return createHash("sha256").update(JSON.stringify([assistantModelName(), base, key])).digest("hex");
}

export function documentModelName(): string { return serverEnv().NVIDIA_DOCUMENT_MODEL; }
export function heavyModelName(): string { return serverEnv().NVIDIA_HEAVY_MODEL; }
