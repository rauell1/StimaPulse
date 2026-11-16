import "server-only";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { isCloudflareWorkers, WORKER_GLOBALS, workerGlobal } from "@/lib/runtime/cloudflare";
import { readBundledFile } from "@/lib/runtime/bundled-file";

/**
 * SVG to PNG through resvg (WebAssembly). The same renderer runs on Node and
 * on Cloudflare Workers, which cannot load native canvas libraries. Rendering
 * a full-size report figure takes about as long as the native canvas did.
 */
export const EXPORT_FONT_FAMILY = "Noto Sans";

let ready: Promise<Uint8Array> | undefined;

async function loadWasm(): Promise<WebAssembly.Module | Uint8Array> {
  // Workers forbid compiling WebAssembly at runtime, so the Worker entry point
  // imports the module at build time and registers it.
  if (isCloudflareWorkers()) return workerGlobal<WebAssembly.Module>(WORKER_GLOBALS.resvgWasm);
  const [{ readFile }, { createRequire }] = await Promise.all([import("node:fs/promises"), import("node:module")]);
  const require = createRequire(import.meta.url);
  return new Uint8Array(await readFile(require.resolve("@resvg/resvg-wasm/index_bg.wasm")));
}

/** Initialises the renderer once and returns the export font. */
function prepare(): Promise<Uint8Array> {
  ready ??= (async () => {
    const [wasm, font] = await Promise.all([loadWasm(), readBundledFile("src/lib/reports/fonts/NotoSans-Regular.ttf")]);
    try {
      await initWasm(wasm);
    } catch (error) {
      // initWasm may only run once per isolate; a second call is harmless.
      if (!String(error).includes("Already initialized")) throw error;
    }
    return font;
  })().catch(error => { ready = undefined; throw error; });
  return ready;
}

export async function svgToPng(svg: string, options: { width?: number } = {}): Promise<Uint8Array> {
  const font = await prepare();
  const resvg = new Resvg(svg, {
    font: { fontBuffers: [font], defaultFontFamily: EXPORT_FONT_FAMILY, loadSystemFonts: false },
    fitTo: options.width ? { mode: "width", value: options.width } : { mode: "original" },
  });
  try {
    const rendered = resvg.render();
    try { return rendered.asPng(); } finally { rendered.free(); }
  } finally {
    resvg.free();
  }
}
