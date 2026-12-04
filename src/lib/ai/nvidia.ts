import { createHash } from "node:crypto";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { type LanguageModel, type LanguageModelMiddleware, wrapLanguageModel } from "ai";
import { serverEnv } from "@/lib/config/env";

const DEFAULT_AI_BASE_URL = "https://integrate.api.nvidia.com/v1";

function aiBaseUrl(): string {
  return process.env.AI_BASE_URL?.trim() || process.env.NVIDIA_BASE_URL?.trim() || DEFAULT_AI_BASE_URL;
}

/** Splits a raw key string (comma, newline, semicolon, or space separated) into clean unique keys. */
export function parseKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  const items = raw
    .split(/[\n,;\s]+/)
    .map((key) => key.trim().replace(/^["']|["']$/g, ""))
    .filter((key) => key.length > 0);
  return Array.from(new Set(items));
}

/**
 * Two-model rule (owner's standing instruction, 25 November 2026): StimaPulse
 * uses exactly two NVIDIA models, a heavy one and a light one, and no other.
 *
 *   AI_MODEL_HEAVY1  live heavy model (run analysis, document extraction)
 *   AI_MODEL_LIGHT1  live light model (the assistant chat)
 *   AI_MODEL_HEAVY2  spare heavy model, used only while AI_MODEL_HEAVY1 is empty
 *   AI_MODEL_LIGHT2  spare light model, used only while AI_MODEL_LIGHT1 is empty
 *
 * Every workload starts on its own tier's model and retries once on the other
 * if the call fails, or (for non-streaming calls) if the reply is cut off by
 * the token budget. Keys: chat uses NVIDIA_API_KEY2 (light); run analysis and
 * document extraction use NVIDIA_API_KEY1 (heavy); see tierKeys. Every
 * call goes to NVIDIA's hosted endpoint; there are no per-workload model or
 * endpoint settings.
 */
export const DEFAULT_HEAVY_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const DEFAULT_LIGHT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

type ModelEnv = Partial<Record<"AI_MODEL_HEAVY1" | "AI_MODEL_HEAVY2" | "AI_MODEL_LIGHT1" | "AI_MODEL_LIGHT2", string>>;

export function heavyModelName(env: ModelEnv = serverEnv()): string {
  return env.AI_MODEL_HEAVY1 || env.AI_MODEL_HEAVY2 || DEFAULT_HEAVY_MODEL;
}

export function lightModelName(env: ModelEnv = serverEnv()): string {
  return env.AI_MODEL_LIGHT1 || env.AI_MODEL_LIGHT2 || DEFAULT_LIGHT_MODEL;
}

type ProviderModel = Parameters<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>[0]["model"];

/**
 * The primary model, retried once on the secondary when the call throws, or
 * when a non-streaming reply stops at the token limit. A stream falls back only
 * if it fails to start. A caller's abort (timeout or disconnect) is never retried.
 */
export function withFallback(primary: ProviderModel, secondary: ProviderModel): LanguageModel {
  return wrapLanguageModel({
    model: primary,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate, params }) => {
        let cutOff: Awaited<ReturnType<typeof doGenerate>> | undefined;
        try {
          const result = await doGenerate();
          if (result.finishReason?.unified !== "length") return result;
          cutOff = result;
        } catch (error) {
          if (params.abortSignal?.aborted) throw error;
        }
        try {
          return await secondary.doGenerate(params);
        } catch (error) {
          if (cutOff) return cutOff;
          throw error;
        }
      },
      wrapStream: async ({ doStream, params }) => {
        try {
          return await doStream();
        } catch (error) {
          if (params.abortSignal?.aborted) throw error;
          return secondary.doStream(params);
        }
      },
    },
  });
}

function modelPair(binding: { name: string; baseURL: string; apiKey: string }, first: "heavy" | "light"): LanguageModel {
  const env = serverEnv();
  const provider = createOpenAICompatible({ ...binding, includeUsage: true });
  const [primary, secondary] = first === "heavy"
    ? [heavyModelName(env), lightModelName(env)]
    : [lightModelName(env), heavyModelName(env)];
  return primary === secondary ? provider(primary) : withFallback(provider(primary), provider(secondary));
}

/**
 * Keys for one tier, in the order to try them. NVIDIA_API_KEY1 is the heavy
 * model's key and NVIDIA_API_KEY2 the light model's (the names every Rauell
 * project uses); each tier falls back to the other. The older names still
 * work: NVIDIA_HEAVY_API_KEY (heavy) and NVIDIA_API_KEY (light).
 */
export function tierKeys(tier: "heavy" | "light", env: ReturnType<typeof serverEnv> = serverEnv()): string[] {
  const heavy = [env.NVIDIA_API_KEY1, env.NVIDIA_HEAVY_API_KEY];
  const light = [env.NVIDIA_API_KEY2, env.NVIDIA_API_KEY];
  const ordered = tier === "heavy" ? [...heavy, ...light] : [...light, ...heavy];
  return Array.from(new Set(ordered.flatMap((raw) => parseKeys(raw))));
}

/** Whether any NVIDIA key is configured. */
export function nvidiaConfigured(env: ReturnType<typeof serverEnv> = serverEnv()): boolean {
  return tierKeys("light", env).length > 0;
}

/**
 * Resolves the assistant chat model: the light model, then the heavy one.
 * Fails closed if neither NVIDIA credential is configured.
 */
export function resolveModel(): LanguageModel {
  const keys = tierKeys("light");
  if (keys.length === 0) {
    throw new Error("NVIDIA_API_KEY is required; paid gateway fallback is disabled.");
  }
  return modelPair({ name: "nvidia", baseURL: aiBaseUrl(), apiKey: keys[0] }, "light");
}

/** Stable identifier recorded with assistant usage: the chat's first (light) model. */
export function assistantModelName(): string {
  return lightModelName();
}

/**
 * Resolves the heavy model, then the light one, for one-time, per-run analysis.
 * Uses the heavy key first (see tierKeys) and fails closed if no key is set.
 */
export function resolveHeavyModel(): LanguageModel {
  const keys = tierKeys("heavy");
  if (keys.length === 0) {
    throw new Error("NVIDIA_API_KEY is required; paid gateway fallback is disabled.");
  }
  return modelPair({ name: "nvidia-heavy", baseURL: aiBaseUrl(), apiKey: keys[0] }, "heavy");
}

/** Document extraction: the heavy model (it reads documents and images), then the light one, on the heavy key. */
export function resolveDocumentModel(): LanguageModel {
  const apiKey = tierKeys("heavy")[0];
  if (!apiKey) throw new Error("NVIDIA_API_KEY is required; paid gateway fallback is disabled.");
  return modelPair({ name: "nvidia-document", baseURL: aiBaseUrl(), apiKey }, "heavy");
}

/** Bind health evidence to the current model, endpoint and credential without storing secrets. */
export function assistantBindingSignature(): string {
  const key = tierKeys("light")[0] ?? "";
  return createHash("sha256").update(JSON.stringify([assistantModelName(), aiBaseUrl(), key])).digest("hex");
}

export function documentModelName(): string { return heavyModelName(); }
