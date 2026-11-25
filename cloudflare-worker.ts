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

// Bot probes for other platforms' files (WordPress, .env, .php and similar).
// Kept in step with SCANNER_* in src/proxy.ts, but answered here so a probe
// never starts the Next.js server.
const SCANNER_PROBE_PATTERN = /\.(?:php|asp|aspx|jsp|cgi|env|git|sql|bak)$/i;
const SCANNER_PREFIXES = ["/wp-admin", "/wp-content", "/wp-includes", "/wp-json"];

const worker = {
  async fetch(request: Request, env: unknown, ctx: Context): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/_bundled/")) return new Response("Not found", { status: 404 });
    // Uptime monitors ping /healthz hourly, when the Worker is usually cold.
    // Answering here skips loading the Next.js server, which cost about 380 ms
    // of CPU per ping. /api/health still checks the database.
    if (pathname === "/healthz" && (request.method === "GET" || request.method === "HEAD")) {
      const body = request.method === "HEAD" ? null : JSON.stringify({ status: "ok", timestamp: new Date().toISOString() });
      return new Response(body, { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    if (SCANNER_PROBE_PATTERN.test(pathname) || SCANNER_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400" } });
    }
    // The PC malware scan worker is disabled (docs/MALWARE_SCAN_WORKER.md). Its polls are
    // answered here, before Next.js starts, so a forgotten worker costs almost no CPU.
    if (pathname === "/api/scan-worker") {
      return new Response("Scan worker disabled", { status: 410, headers: { "Cache-Control": "no-store" } });
    }
    return openNextWorker.fetch(request, env, ctx);
  },
};

export default worker;
