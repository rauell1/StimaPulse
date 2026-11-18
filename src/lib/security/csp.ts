export function buildContentSecurityPolicy(nonce: string, isDevelopment: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Google Analytics 4 and Meta Pixel beacons (the scripts themselves load via 'strict-dynamic').
    // Studio site map tiles (satellite imagery and street map), images only.
    "img-src 'self' blob: data: https://*.google-analytics.com https://*.googletagmanager.com https://www.facebook.com https://server.arcgisonline.com https://tile.openstreetmap.org",
    "font-src 'self'",
    // Client uploads use the Blob API, including multipart subpaths.
    "connect-src 'self' https://vercel.com/api/blob https://vercel.com/api/blob/ https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.facebook.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/**
 * Policy for the public marketing pages, which are prerendered and served
 * from the page cache (open-next.config.ts). Cached HTML cannot carry a
 * per-request nonce, so scripts are limited to this site, its inline
 * bootstrap code and the analytics hosts instead. Sign-in, the workspace and
 * account pages keep the nonce policy above (src/proxy.ts).
 */
export function buildPublicContentSecurityPolicy(isDevelopment: boolean): string {
  return buildContentSecurityPolicy("", isDevelopment)
    .split("; ")
    .map((directive) => {
      if (directive.startsWith("script-src ")) {
        return `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net https://static.cloudflareinsights.com${isDevelopment ? " 'unsafe-eval'" : ""}`;
      }
      if (directive.startsWith("connect-src ")) return `${directive} https://cloudflareinsights.com`;
      return directive;
    })
    .join("; ");
}
