import type { NextConfig } from "next";

/**
 * Baseline security headers applied to every route.
 *
 * Next.js 16 SRI hashes protect external framework scripts without forcing
 * every page into dynamic rendering solely to mint a nonce. App Router still
 * emits inline bootstrap/Flight scripts, so the documented non-nonce policy
 * must allow inline scripts for hydration. All other resource classes remain
 * explicit and deny-by-default.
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
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' blob: data:",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ].join("; "),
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
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  experimental: {
    sri: { algorithm: "sha256" },
  },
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
