import "server-only";
import { isCloudflareWorkers } from "./cloudflare";

/**
 * Files the server reads at runtime (fonts, video templates). Keep this list
 * in sync with scripts/cloudflare/copy-bundled-files.mjs, which copies them
 * into public/_bundled for the Cloudflare build. Cloudflare Workers have no
 * filesystem, so there they are read through the static assets binding; the
 * Worker entry point refuses public requests for /_bundled/*.
 */
export type BundledFile =
  | "src/lib/reports/fonts/NotoSans-Regular.ttf"
  | "src/features/marketing/og-fonts/Inter-Regular.otf"
  | "src/features/marketing/og-fonts/Inter-Bold.otf"
  | `services/video-templates/proposal-v1/dist/${string}.zip`;

export async function readBundledFile(file: BundledFile): Promise<Uint8Array> {
  if (isCloudflareWorkers()) {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const assets = (env as { ASSETS?: { fetch(request: Request): Promise<Response> } }).ASSETS;
    if (!assets) throw new Error("The ASSETS binding is not configured");
    const response = await assets.fetch(new Request(`https://assets.local/_bundled/${file}`));
    if (!response.ok) throw new Error(`Bundled file ${file} is missing (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }
  const [{ readFile }, path] = await Promise.all([import("node:fs/promises"), import("node:path")]);
  return new Uint8Array(await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), file)));
}
