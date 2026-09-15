/**
 * AI model registry.
 *
 * Models are organized by ROLE, not by name. Each role has a specialized
 * purpose, a note on when it operates, and an ORDERED list of NVIDIA model ids
 * (primary first, then fallbacks). The resilient client (see nvidia.ts) walks
 * this list, rotating across the configured API keys, so a rate-limited or
 * unavailable model never takes a feature down.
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
      // Primary: Leading accuracy for reasoning, chat, instruction following.
      "nvidia/llama-3.3-nemotron-super-49b-v1.5",
      // Reliable fallback.
      "meta/llama-3.3-70b-instruct",
      // Small, fast fallback so chat still answers under load.
      "nvidia/nvidia-nemotron-nano-9b-v2",
    ],
  },
  reasoning: {
    purpose:
      "Perform deep commercial and engineering analysis for proposals and complex system assessments.",
    whenToUse: "Project proposal generation and in-depth report insights.",
    models: [
      // Hybrid MoE, 1M context, agentic reasoning.
      "nvidia/nemotron-3-super-120b-a12b",
      "nvidia/llama-3.3-nemotron-super-49b-v1.5",
    ],
  },
  fast: {
    purpose:
      "Provide quick, low-latency summary bullet points and site recommendations.",
    whenToUse: "Overview cards and rapid cockpit hints.",
    models: [
      // Snappy for quick assistant replies.
      "nvidia/nvidia-nemotron-nano-9b-v2",
      "meta/llama-3.3-70b-instruct",
    ],
  },
  draft: {
    purpose:
      "Draft on-brand marketing and newsletter copy for human approval before any send.",
    whenToUse:
      "Phase 3 broadcast automation. Output must pass the no-dash sanitizer and explicit human approval before it reaches subscribers.",
    models: [
      "nvidia/nemotron-3-super-120b-a12b",
      "nvidia/llama-3.3-nemotron-super-49b-v1.5",
    ],
  },
  safety: {
    purpose:
      "Screen AI-drafted copy for unsafe or off-policy content before human review.",
    whenToUse:
      "Optional pre-check in the broadcast pipeline; advisory only, never the sole gate.",
    models: [
      "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
      "nvidia/nvidia-nemotron-nano-9b-v2",
    ],
  },
};
