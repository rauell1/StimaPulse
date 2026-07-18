import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { serverEnv } from "@/lib/config/env";
import { AI_ROLES, type AiRole } from "./models";

/**
 * Resilient NVIDIA client.
 *
 * NVIDIA's build.nvidia.com endpoint is OpenAI-compatible. The free tier is
 * rate limited, so NVIDIA_API_KEY holds a comma-separated list of keys. This
 * module spreads load across those keys and falls back across a role's model
 * list, entirely at the HTTP layer, so failover happens before any bytes stream
 * to the client. If NVIDIA is unreachable or unconfigured, callers fall back to
 * the configured gateway model; the site itself never depends on AI being up.
 */

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const ATTEMPT_TIMEOUT_MS = 30_000;

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

/** Splits the comma-separated NVIDIA_API_KEY into trimmed, non-empty keys. */
export function parseKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key.length > 0);
}

export type AttemptDecision = "ok" | "retry-key" | "next-model" | "surface";

/**
 * Decides what to do with an HTTP status:
 * - ok: success, stream it.
 * - next-model: the model is unavailable (404); try the next model.
 * - retry-key: transient or auth/rate-limit issue; try the next key.
 * - surface: a real request error (e.g., 400); return it so the caller sees it.
 */
export function classifyStatus(status: number): AttemptDecision {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404) return "next-model";
  if (
    status === 401 ||
    status === 403 ||
    status === 408 ||
    status === 409 ||
    status === 425 ||
    status === 429 ||
    (status >= 500 && status <= 599)
  ) {
    return "retry-key";
  }
  return "surface";
}

// Rotates the starting key per request so load spreads across keys and process
// instances do not all hammer the same key first.
let keyCursor = 0;

/**
 * Builds a fetch that retries a request across keys and models. Because failover
 * happens on the initial HTTP response (where rate limits appear) before the
 * streaming body is read, it works transparently for streaming responses.
 */
function createResilientFetch(keys: string[], models: string[]): typeof fetch {
  const resilientFetch = async (
    input: FetchInput,
    init?: FetchInit,
  ): Promise<Response> => {
    const start = keys.length ? keyCursor++ % keys.length : 0;
    const keyCount = Math.max(keys.length, 1);

    let baseBody: Record<string, unknown> | undefined;
    if (typeof init?.body === "string") {
      try {
        baseBody = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        baseBody = undefined;
      }
    }

    let lastResponse: Response | undefined;
    let lastError: unknown;

    for (const model of models) {
      // Rewrite the model so a single streamText call can fail over across
      // models. Drop content-length; the body size changes and fetch recomputes.
      const body = baseBody
        ? JSON.stringify({ ...baseBody, model })
        : init?.body;

      let advanceModel = false;
      for (let i = 0; i < keyCount && !advanceModel; i += 1) {
        const key = keys.length ? keys[(start + i) % keys.length] : undefined;
        const headers = new Headers(init?.headers);
        headers.delete("content-length");
        if (key) headers.set("authorization", `Bearer ${key}`);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
        const external = init?.signal ?? undefined;
        const onAbort = () => controller.abort();
        if (external) {
          if (external.aborted) controller.abort();
          else external.addEventListener("abort", onAbort);
        }

        try {
          const response = await fetch(input, {
            ...init,
            body,
            headers,
            signal: controller.signal,
          });
          const decision = classifyStatus(response.status);
          if (decision === "ok" || decision === "surface") return response;
          // Free the connection before retrying.
          await response.arrayBuffer().catch(() => {});
          lastResponse = response;
          if (decision === "next-model") advanceModel = true;
        } catch (error) {
          lastError = error;
        } finally {
          clearTimeout(timer);
          if (external) external.removeEventListener("abort", onAbort);
        }
      }
    }

    if (lastResponse) return lastResponse;
    throw lastError ?? new Error("NVIDIA request failed for all keys and models");
  };

  return resilientFetch as unknown as typeof fetch;
}

/**
 * Resolves a language model for a role. Uses the resilient NVIDIA client when
 * keys are configured; otherwise falls back to the configured gateway model
 * string so the assistant still works without NVIDIA. Never throws.
 */
export function resolveModel(role: AiRole): LanguageModel {
  const env = serverEnv();
  const keys = parseKeys(env.NVIDIA_API_KEY);
  const models = AI_ROLES[role].models;

  if (keys.length > 0 && models.length > 0) {
    const provider = createOpenAICompatible({
      name: "nvidia",
      baseURL: NVIDIA_BASE_URL,
      apiKey: keys[0],
      fetch: createResilientFetch(keys, models),
    });
    return provider(models[0]);
  }

  // No NVIDIA keys configured: fall back to the gateway model string.
  return env.AI_MODEL;
}
