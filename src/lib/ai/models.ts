/**
 * AI model registry.
 *
 * Models are organized by ROLE, not by name. Each role has a specialized
 * purpose, a note on when it operates, and an ORDERED list of NVIDIA model ids
 * (primary first, then fallbacks).
 *
 * NOTE: nvidia.ts's resolveModel() currently ignores this registry and
 * pins every role to meta/llama-3.3-70b-instruct via Vercel AI Gateway
 * (NVIDIA account access for this key could not serve any of the models
 * below). This registry stays as the intended per-role model plan for
 * when NVIDIA routing is restored.
 *
 * Model ids are the NVIDIA build.nvidia.com / NIM catalog slugs. Confirm exact
 * ids against the NVIDIA API if a model is renamed or retired; an unknown id
 * simply falls through to the next entry.
 */

export type AiRole = "assistant" | "reasoning" | "fast" | "draft" | "safety";

export interface RoleConfig {
  /** What this role is for. */
  purpose: string;
  /** When it runs in the product. */
  whenToUse: string;
  /** Ordered NVIDIA model ids: primary first, then fallbacks. */
  models: string[];
}

export const AI_ROLES: Record<AiRole, RoleConfig> = {
  assistant: {
    purpose:
      "Explain persisted calculation runs and answer energy questions faithfully, never inventing numbers.",
    whenToUse: "Live: powers the in-app energy assistant chat (streaming).",
    models: [
      // Primary: strong general instruct model, NVIDIA-tuned Llama 3.1 70B.
      "nvidia/llama-3.1-nemotron-70b-instruct",
      // Reliable large fallback.
      "mistralai/mistral-large-2-instruct",
      // Small, fast last resort so chat still answers under load.
      "mistralai/mistral-7b-instruct-v0.3",
    ],
  },
  reasoning: {
    purpose:
      "Perform deep commercial and engineering analysis for proposals and complex system assessments.",
    whenToUse: "Project proposal generation and in-depth report insights.",
    models: [
      // Hybrid MoE, 1M context, agentic reasoning.
      "nvidia/nemotron-3-super-120b-a12b",
      "nvidia/llama-3.1-nemotron-70b-instruct",
    ],
  },
  fast: {
    purpose:
      "Provide quick, low-latency summary bullet points and site recommendations.",
    whenToUse: "Overview cards and rapid cockpit hints.",
    models: [
      // Snappy MoE for quick assistant replies.
      "nvidia/nemotron-nano-3-30b-a3b",
      "mistralai/mistral-7b-instruct-v0.3",
    ],
  },
  draft: {
    purpose:
      "Draft on-brand marketing and newsletter copy for human approval before any send.",
    whenToUse:
      "Phase 3 broadcast automation. Output must pass the no-dash sanitizer and explicit human approval before it reaches subscribers.",
    models: [
      "nvidia/nemotron-3-super-120b-a12b",
      "nvidia/llama-3.1-nemotron-70b-instruct",
    ],
  },
  safety: {
    purpose:
      "Screen AI-drafted copy for unsafe or off-policy content before human review.",
    whenToUse:
      "Optional pre-check in the broadcast pipeline; advisory only, never the sole gate.",
    models: [
      "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
      "nvidia/llama-3.1-nemoguard-8b-content-safety",
    ],
  },
};
