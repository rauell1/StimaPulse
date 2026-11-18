/**
 * Stand-in for the `undici` package (next.config.ts resolveAlias).
 *
 * @vercel/blob imports `fetch` from undici. On Cloudflare Workers undici's
 * HTTP client compiles WebAssembly when it makes its first request, which
 * Workers forbid ("Wasm code generation disallowed by embedder"), so every
 * read from the legacy Blob store failed, including the scan worker's poll
 * and the copy-from-blob job. The platform fetch does the same job here.
 */
export const fetch: typeof globalThis.fetch = (...args) => globalThis.fetch(...args);
