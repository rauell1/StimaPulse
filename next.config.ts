import path from "node:path";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { RETIRED_ARTICLES } from "./src/features/marketing/articles/retired";

/**
 * Baseline security headers applied to every route.
 *
 * Script CSP is generated per request in proxy.ts so Next can attach a nonce
 * to framework and application scripts. Experimental SRI stays disabled after
 * a deployed Turbopack integrity mismatch blocked authentication hydration.
 */
const securityHeaders = [
  // Only meaningful over HTTPS; harmless in local dev.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Deny powerful browser features we do not use.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const staticCacheHeaders = [
  {
    key: "Cache-Control",
    value: "public, max-age=31536000, immutable",
  },
];

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  env: {
    // Cloudflare Workers Builds sets WORKERS_CI_COMMIT_SHA, GitHub Actions GITHUB_SHA.
    APP_BUILD_SHA: process.env.WORKERS_CI_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "",
  },
  // pdf-parse ships PDF.js and its worker as separate files; keep them out of
  // the Next.js bundle (see src/lib/ai/pdf-runtime.ts for Cloudflare Workers).
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
  // See src/lib/runtime/undici-fetch.ts: undici cannot run on Workers.
  turbopack: { resolveAlias: { undici: "./src/lib/runtime/undici-fetch.ts" } },
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, undici: path.resolve("src/lib/runtime/undici-fetch.ts") };
    return config;
  },
  // Files read at runtime on Node. On Cloudflare Workers the same files are
  // served from the assets binding (src/lib/runtime/bundled-file.ts).
  outputFileTracingIncludes: {
    "/api/billing/receipts/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf"],
    "/og/**": ["./src/features/marketing/og-fonts/*.otf"],
    "/workspace/projects/*/proposal/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf", "./node_modules/@resvg/resvg-wasm/index_bg.wasm"],
    "/workspace/projects/*/report/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf", "./node_modules/@resvg/resvg-wasm/index_bg.wasm"],
    "/workspace/organization": ["./src/lib/reports/fonts/NotoSans-Regular.ttf", "./node_modules/@resvg/resvg-wasm/index_bg.wasm"],
    "/api/runs/*/export/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf", "./node_modules/@resvg/resvg-wasm/index_bg.wasm"],
    "/api/runs/*/videos": ["./services/video-templates/proposal-v1/dist/*.zip"],
    "/api/runs/*/figures/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf", "./node_modules/@resvg/resvg-wasm/index_bg.wasm"],
    "/api/scan-worker": ["./node_modules/pdf-parse/dist/**/*", "./node_modules/pdfjs-dist/legacy/build/**/*"],
    "/api/uploads/**": ["./node_modules/pdf-parse/dist/**/*", "./node_modules/pdfjs-dist/legacy/build/**/*"],
  },
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "www.stimapulse.com",
          },
        ],
        destination: "https://stimapulse.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "safaricharge.vercel.app",
          },
        ],
        destination: "https://stimapulse.com/:path*",
        permanent: true,
      },
      // Former placeholder routes; send old bookmarks to the real workspace.
      { source: "/dashboard", destination: "/workspace", permanent: true },
      { source: "/projects", destination: "/workspace/projects", permanent: true },
      { source: "/battery-health", destination: "/workspace", permanent: true },
      ...Object.entries(RETIRED_ARTICLES).map(([from, to]) => ({ source: `/articles/${from}`, destination: `/articles/${to}`, permanent: true })),
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*).(ico|png|jpg|jpeg|svg|webp|woff2)",
        headers: staticCacheHeaders,
      },
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG || "rauell-systems",
  project: process.env.SENTRY_PROJECT || "stimapulse",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  // Build-time instrumentation wraps every server dependency so Sentry can
  // trace it through diagnostics channels. Cloudflare Workers cannot register
  // those channels ("Failed to register diagnostics-channel injection hooks"),
  // so it recorded nothing, yet it made the Worker roughly three times larger
  // and every cold start correspondingly slower. Errors are still reported.
  buildTimeInstrumentation: false,
  // The proxy (middleware) runs on every request, so it should stay small.
  // Wrapping it for Sentry tracing added about 3 MB to it; errors from pages,
  // route handlers and actions are still reported (instrumentation.ts).
  webpack: { autoInstrumentMiddleware: false },
  bundleSizeOptimizations: { excludeDebugStatements: true },
});
