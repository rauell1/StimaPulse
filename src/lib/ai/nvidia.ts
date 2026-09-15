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
