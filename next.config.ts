import type { NextConfig } from "next";

/**
 * Baseline security headers applied to every route.
 *
 * A full Content-Security-Policy with per-request nonces is intentionally
 * deferred: Next.js inline runtime scripts require nonce plumbing through
 * proxy.ts, and a wrong CSP silently breaks hydration and OAuth redirects.
 * Until then we ship the headers that cannot break the app plus
 * frame-ancestors, which covers clickjacking. See docs/THREAT_MODEL.md.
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
  // Disallow all framing (clickjacking). X-Frame-Options kept for old agents.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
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
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/_next/static/(.*)",
        headers: staticCacheHeaders,
      },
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

export default nextConfig;
