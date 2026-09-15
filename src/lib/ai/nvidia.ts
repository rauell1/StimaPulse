import { gateway, type LanguageModel } from "ai";

/**
 * Resolves the language model used for all AI roles.
 *
 * Pinned strictly to meta/llama-3.3-70b-instruct via Vercel AI Gateway.
 * NVIDIA previously served the assistant, but its live catalog does not
 * carry this model at all, and every NVIDIA model configured for these
 * roles was either retired or not authorized for this account's key
 * (confirmed against NVIDIA's own /v1/models listing and account-level
 * 404s from every configured fallback), so routing through NVIDIA cannot
 * serve this model.
 */
export function resolveModel(): LanguageModel {
  return gateway("meta/llama-3.3-70b-instruct");
}
