import { NextRequest, NextResponse } from "next/server";
import { authSdk } from "@/lib/auth-sdk";
import { logger } from "@/lib/observability/logger";
import { isRscOrActionRequest } from "@/lib/security/request-kind";
import { buildContentSecurityPolicy, buildPublicContentSecurityPolicy } from "@/lib/security/csp";

/**
 * Route protection for /workspace.
 *
 * The Neon Auth middleware redirects unauthenticated requests to the HTML
 * sign-in page with a 307. That is correct for full document navigations
 * (the browser just follows it), but for React Server Component
 * navigations, prefetches, and Server Actions the client router expects an
 * RSC response - an HTML redirect makes Next throw error E394 ("An
 * unexpected response was received from the server") and trip the error
 * boundary. See the beacon that surfaced this on production /workspace.
 *
 * Those RSC/action requests are therefore passed through to the route,
 * where the layout, pages, and actions each re-check the session with
 * `auth.getSession()` and redirect via Next's native mechanism (which the
 * router follows cleanly). This is safe: the middleware is defense in
 * depth; server-side session checks are the real enforcement, and every
 * workspace data query is org-scoped behind a resolved session.
 */
const authMiddleware = authSdk.middleware({ loginUrl: "/auth/sign-in" });

/**
 * Top-level paths of src/app/(dashboard), which are dynamic, signed-in pages.
 * /exchange (the retired supplier RFQ pages) stays listed so old invitation
 * links, which carry a token, never get the cacheable public policy.
 */
const DASHBOARD_PREFIXES = ["/workspace", "/account", "/exchange"];
const SCANNER_PROBE_PATTERN = /\.(?:php|asp|aspx|jsp|cgi|env|git|sql|bak)$/i;
const SCANNER_PREFIXES = ["/wp-admin", "/wp-content", "/wp-includes", "/wp-json"];

export default async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (SCANNER_PROBE_PATTERN.test(pathname) || SCANNER_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400" } });
  }

  const nonce = btoa(crypto.randomUUID());
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const hostname = (request.headers.get("host") || request.nextUrl.hostname || "").split(":")[0].toLowerCase();
  const isAppDomain = hostname.startsWith("app.");
  const isNonCanonicalHost = hostname.endsWith(".workers.dev") || hostname.endsWith(".vercel.app");
  const fullPath = pathname + request.nextUrl.search;
  requestHeaders.set("x-current-path", fullPath);
  const securedRequest = new NextRequest(request, { headers: requestHeaders });

  // app.stimapulse.com/ opens the real workspace overview. It used to
  // rewrite to a placeholder /dashboard page with no content.
  if (isAppDomain && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/workspace";
    const response = NextResponse.redirect(url);
    response.headers.set("Content-Security-Policy", policy);
    return response;
  }

  // Auth guard: protect app domain and workspace routes
  const publicEntry = pathname === "/team-invitation" || pathname.startsWith("/auth/");
  const isProtectedRoute = !publicEntry && (isAppDomain || pathname.startsWith("/workspace") || pathname.startsWith("/account"));
  
  // Public marketing pages are prerendered and cached, so they get the fixed
  // public policy and no per-request nonce. Sign-in, invitations, the
  // workspace, account pages and the app domain keep the nonce policy.
  // Every page under src/app/(dashboard) renders per request, so it keeps
  // the nonce policy.
  const isDashboardPage = DASHBOARD_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const usesPublicPolicy = !isAppDomain && !isProtectedRoute && !publicEntry && !isDashboardPage && !pathname.startsWith("/api/");
  if (usesPublicPolicy) {
    const publicHeaders = new Headers(request.headers);
    publicHeaders.set("x-current-path", fullPath);
    const response = NextResponse.next({ request: { headers: publicHeaders } });
    response.headers.set("Content-Security-Policy", buildPublicContentSecurityPolicy(process.env.NODE_ENV === "development"));
    if (isNonCanonicalHost) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  }

  if (!isProtectedRoute) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", policy);
    if (isNonCanonicalHost) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  }

  const isRscOrAction = isRscOrActionRequest(request.headers);
  if (isRscOrAction) {
    logger.info("proxy-pass-rsc", {
      path: request.nextUrl.pathname,
    });
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", policy);
    return response;
  }
  
  const response = await authMiddleware(securedRequest);
  response.headers.set("Content-Security-Policy", policy);
  const location = response.headers.get("location");

  // Preserve return path if Neon Auth redirects unauthenticated visitors to /auth/sign-in
  if (location && response.status >= 300 && response.status < 400) {
    try {
      const redirectUrl = new URL(location, request.nextUrl.origin);
      if (redirectUrl.pathname === "/auth/sign-in" && !redirectUrl.searchParams.has("next") && !redirectUrl.searchParams.has("callbackUrl")) {
        redirectUrl.searchParams.set("next", fullPath);
        const rewritten = NextResponse.redirect(redirectUrl, {
          status: response.status,
          headers: response.headers,
        });
        rewritten.headers.set("Content-Security-Policy", policy);
        return rewritten;
      }
    } catch {
      // Keep original response on error
    }
  }
  logger.info("proxy-auth-check", {
    path: request.nextUrl.pathname,
    status: response.status,
    redirectDestination: location ? location.split("?")[0] : undefined,
  });
  return response;
}

export const config = {
  matcher: [{
    source: "/((?!api|healthz|_next/static|_next/image|visuals/|favicon.ico|icon.png|apple-icon.png|opengraph-image.png).*)",
    missing: [
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ],
  }],
};

