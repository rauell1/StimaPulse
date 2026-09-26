import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { serverEnv } from "@/lib/config/env";

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";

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
 * Resolves the language model used for all AI roles.
 *
 * Pinned strictly to nvidia/nemotron-3.5-lightning-30b-a3b via NVIDIA's
 * hosted API. Confirmed on the account's build.nvidia.com dashboard as a
 * "Free Endpoint" model, so it's actually invokable by this account's key
 * (unlike several other NVIDIA models tried, which returned "Function not
 * found for account" -- catalog-listed but not entitled for hosted
 * invocation). Chosen over the previously used meta/llama-3.2-90b-vision-
 * instruct (a 90B dense model) for latency: this is a ~3B-active-parameter
 * MoE ("Lightning"), NVIDIA's own fastest Free Endpoint chat model.
 * meta/llama-3.3-70b-instruct still isn't an option: it does not exist in
 * NVIDIA's catalog at all.
 */
export function resolveModel(): LanguageModel {
  const keys = parseKeys(serverEnv().NVIDIA_API_KEY);
  const provider = createOpenAICompatible({
    name: "nvidia",
    baseURL: NVIDIA_BASE_URL,
    apiKey: keys[0],
  });
  return provider("nvidia/nemotron-3.5-lightning-30b-a3b");
}

/**
 * Resolves the heavier model used for one-time, per-run analysis (see
 * src/features/workspace/run-analysis.ts) rather than live chat replies.
 * Uses NVIDIA_HEAVY_API_KEY when set so this workload's key/quota stays
 * separate from the light chat model's NVIDIA_API_KEY; falls back to
 * NVIDIA_API_KEY so nothing breaks before the second key is configured.
 */
export function resolveHeavyModel(): LanguageModel {
  const keys = parseKeys(serverEnv().NVIDIA_HEAVY_API_KEY ?? serverEnv().NVIDIA_API_KEY);
  const provider = createOpenAICompatible({
    name: "nvidia-heavy",
    baseURL: NVIDIA_BASE_URL,
    apiKey: keys[0],
  });
  return provider("meta/llama-3.2-90b-vision-instruct");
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
  });
  return provider(env.NVIDIA_DOCUMENT_MODEL);
}
