/**
 * Cloudflare Worker entry point.
 *
 * Wraps the OpenNext-generated worker (.open-next/worker.js, build output) and
 * registers what the Next.js server bundle cannot import itself on Workers:
 *
 * - the resvg WebAssembly module (Workers only accept WebAssembly compiled at
 *   build time), used for report figures and logos (src/lib/reports/rasterize.ts);
 * - the PDF.js worker and a DOMMatrix implementation, used for PDF text
 *   extraction (src/lib/ai/pdf-runtime.ts).
 *
 * It also refuses public requests for /_bundled/*: those files (fonts, video
 * templates) are read by the app through the assets binding only.
 *
 * Wrangler bundles this file; it is excluded from tsconfig.json because the
 * generated worker has no stable types.
 */
// @ts-expect-error Generated at build time.
import openNextWorker from "./.open-next/worker.js";
// @ts-expect-error Wrangler imports .wasm files as compiled WebAssembly modules.
import resvgWasm from "./node_modules/@resvg/resvg-wasm/index_bg.wasm";
import * as pdfjsWorker from "./node_modules/pdf-parse/dist/worker/pdf.worker.mjs";
import CSSMatrix from "@thednp/dommatrix";

// @ts-expect-error Generated at build time.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const registry = globalThis as Record<symbol, unknown>;
registry[Symbol.for("stimapulse.resvgWasm")] = resvgWasm;
registry[Symbol.for("stimapulse.pdfjsWorker")] = pdfjsWorker;
registry[Symbol.for("stimapulse.domMatrix")] = CSSMatrix;

type Context = { waitUntil(promise: Promise<unknown>): void };

const worker = {
  async fetch(request: Request, env: unknown, ctx: Context): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/_bundled/")) return new Response("Not found", { status: 404 });
    // The PC malware scan worker is disabled (docs/MALWARE_SCAN_WORKER.md). Its polls are
    // answered here, before Next.js starts, so a forgotten worker costs almost no CPU.
    if (pathname === "/api/scan-worker") {
      return new Response("Scan worker disabled", { status: 410, headers: { "Cache-Control": "no-store" } });
    }
    return openNextWorker.fetch(request, env, ctx);
  },
};

export default worker;
