// Copies files the server reads at runtime into public/_bundled so the
// Cloudflare build ships them as static assets. Keep this list in sync with
// the BundledFile type in src/lib/runtime/bundled-file.ts. The Worker entry
// point (cloudflare-worker.ts) refuses public requests for /_bundled/*.
import { cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { globSync } from "node:fs";

const files = [
  "src/lib/reports/fonts/NotoSans-Regular.ttf",
  "src/features/marketing/og-fonts/Inter-Regular.otf",
  "src/features/marketing/og-fonts/Inter-Bold.otf",
  ...globSync("services/video-templates/proposal-v1/dist/*.zip"),
];

rmSync("public/_bundled", { recursive: true, force: true });
for (const file of files) {
  if (!existsSync(file)) throw new Error(`Missing bundled file: ${file}`);
  const target = join("public/_bundled", file);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
}
console.log(`Copied ${files.length} runtime files to public/_bundled`);
