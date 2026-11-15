/**
 * Helpers for code that runs both on Node (local development, tests, scripts)
 * and on Cloudflare Workers (production, through the OpenNext adapter).
 */

/** True inside the Cloudflare Workers runtime. */
export function isCloudflareWorkers(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

/**
 * Values the Worker entry point (cloudflare-worker.ts) registers for the app.
 * That file is bundled by Wrangler for the Workers runtime, so it can import
 * WebAssembly modules and Workers-only shims that the Next.js server bundle
 * cannot. The app reads them here.
 */
export const WORKER_GLOBALS = {
  resvgWasm: Symbol.for("stimapulse.resvgWasm"),
  pdfjsWorker: Symbol.for("stimapulse.pdfjsWorker"),
  domMatrix: Symbol.for("stimapulse.domMatrix"),
} as const;

export function workerGlobal<T>(key: symbol): T {
  const value = (globalThis as Record<symbol, unknown>)[key];
  if (value === undefined) throw new Error(`Worker global ${String(key)} is not registered`);
  return value as T;
}
