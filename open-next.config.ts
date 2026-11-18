import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";

// The public marketing pages are prerendered at build time and served from
// this cache instead of being rendered on every request: an R2 bucket holds
// them (filled at deploy) and the Cloudflare cache in each data center keeps a
// copy close to visitors. Signed-in pages and the county solar pages (which
// read live data) still render per request.
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "long-lived" }),
  enableCacheInterception: true,
});
