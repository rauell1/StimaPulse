import "server-only";
import { isCloudflareWorkers, WORKER_GLOBALS, workerGlobal } from "@/lib/runtime/cloudflare";

/**
 * Loads pdf-parse for text extraction.
 *
 * On Node, pdf-parse brings its own canvas polyfills and worker. On Cloudflare
 * Workers it needs two things the runtime lacks: a DOMMatrix implementation
 * (pure JavaScript, enough for text extraction) and the PDF.js worker module,
 * which runs in-process. The Worker entry point (cloudflare-worker.ts) bundles
 * both and registers them; they are installed here before pdf-parse loads.
 */
export async function loadPdfParse() {
  if (isCloudflareWorkers()) {
    const scope = globalThis as Record<string, unknown>;
    scope.DOMMatrix ??= workerGlobal(WORKER_GLOBALS.domMatrix);
    scope.pdfjsWorker ??= workerGlobal(WORKER_GLOBALS.pdfjsWorker);
  }
  return import("pdf-parse");
}
