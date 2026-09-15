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
 * Pinned strictly to nvidia/meta/llama-3.2-90b-vision-instruct via NVIDIA's
 * hosted API. Confirmed on the account's build.nvidia.com dashboard as a
 * "Free Endpoint" model, meaning it is actually invokable by this account's
 * key (unlike the previously tried NVIDIA models, which returned "Function
 * not found for account" -- they were catalog-listed but not entitled for
 * hosted invocation). meta/llama-3.3-70b-instruct does not exist in NVIDIA's
 * catalog at all, so it cannot be served this way.
 */
export function resolveModel(): LanguageModel {
  const keys = parseKeys(serverEnv().NVIDIA_API_KEY);
  const provider = createOpenAICompatible({
    name: "nvidia",
    baseURL: NVIDIA_BASE_URL,
    apiKey: keys[0],
  });
  return provider("meta/llama-3.2-90b-vision-instruct");
}
