import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { gateway, type LanguageModel } from "ai";
import { serverEnv } from "@/lib/config/env";
import { AI_ROLES, type AiRole } from "./models";

/**
 * Resilient NVIDIA client.
 *
 * NVIDIA's build.nvidia.com endpoint is OpenAI-compatible. The free tier is
 * rate limited, so NVIDIA_API_KEY holds a list of API keys (comma, newline,
 * or semicolon separated). This module spreads load across those keys, tracks
 * key health with automatic cooldowns on rate limits (429) or auth failures
 * (401/403), and falls back across a role's model list if a model returns an
 * error or is unavailable.
 */

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const ATTEMPT_TIMEOUT_MS = 30_000;

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

/** Splits raw NVIDIA_API_KEY string (comma, newline, semicolon, or space separated) into clean unique keys. */
export function parseKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  const items = raw
    .split(/[\n,;\s]+/)
    .map((key) => key.trim().replace(/^["']|["']$/g, ""))
    .filter((key) => key.length > 0);
  return Array.from(new Set(items));
}

export type AttemptDecision = "ok" | "retry-key" | "next-model" | "surface";

/** Cooldown tracker for rate-limited (429) or invalid (401/403) keys. */
const keyCooldowns = new Map<string, number>();

export function markKeyCooldown(key: string, durationMs: number): void {
  keyCooldowns.set(key, Date.now() + durationMs);
}

export function isKeyCoolingDown(key: string): boolean {
  const expiry = keyCooldowns.get(key);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    keyCooldowns.delete(key);
    return false;
  }
  return true;
}

export function clearKeyCooldowns(): void {
  keyCooldowns.clear();
}

/**
 * Decides what to do with an HTTP status:
 * - ok: success, stream it.
 * - next-model: model unavailable, retired, or parameter error (400, 404, 410, 422); try next model.
 * - retry-key: transient auth or rate-limit issue (401, 403, 429, 5xx); try next key.
 * - surface: unexpected error.
 */
export function classifyStatus(status: number): AttemptDecision {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 400 || status === 422 || status === 410) return "next-model";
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

let keyCursor = 0;

/**
 * Builds a fetch that retries a request across keys and models with smart key health tracking.
 */
function createResilientFetch(allKeys: string[], models: string[]): typeof fetch {
  const resilientFetch = async (
    input: FetchInput,
    init?: FetchInit,
  ): Promise<Response> => {
    // Prefer healthy keys (not cooling down). If all are cooling down, use allKeys as fallback.
    const activeKeys = allKeys.filter((k) => !isKeyCoolingDown(k));
    const keysToUse = activeKeys.length > 0 ? activeKeys : allKeys;

    const start = keysToUse.length ? keyCursor++ % keysToUse.length : 0;
    const keyCount = Math.max(keysToUse.length, 1);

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
      const body = baseBody
        ? JSON.stringify({ ...baseBody, model })
        : init?.body;

      let advanceModel = false;
      for (let i = 0; i < keyCount && !advanceModel; i += 1) {
        const key = keysToUse.length ? keysToUse[(start + i) % keysToUse.length] : undefined;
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
          if (decision === "ok") return response;

          if (decision === "retry-key" && key) {
            // Put bad auth keys on 10-min cooldown, rate-limited keys on 30-sec cooldown
            const cooldownMs = response.status === 401 || response.status === 403 ? 600_000 : 30_000;
            markKeyCooldown(key, cooldownMs);
          }

          if (decision === "next-model") {
            advanceModel = true;
          }

          // Drain a clone so the connection can be reused; the original
          // response body stays intact in case it becomes the final
          // lastResponse returned to the caller (the AI SDK reads the body
          // itself to build its error, and a body already consumed here
          // would crash with "ReadableStream is locked").
          await response.clone().arrayBuffer().catch(() => {});
          lastResponse = response;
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

  // No NVIDIA keys configured: fall back to Vercel AI Gateway. AI_MODEL is
  // already gateway-namespaced (e.g. "openai/gpt-4o"). The gateway provider
  // authenticates via AI_GATEWAY_API_KEY locally or OIDC on Vercel deployments,
  // so no explicit key wiring is needed here.
  return gateway(env.AI_MODEL);
}
