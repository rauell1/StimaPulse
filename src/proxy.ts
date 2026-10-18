import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/observability/logger";
import { isRscOrActionRequest } from "@/lib/security/request-kind";
import { buildContentSecurityPolicy } from "@/lib/security/csp";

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
const authMiddleware = auth.middleware({ loginUrl: "/auth/sign-in" });

export default async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const securedRequest = new NextRequest(request, { headers: requestHeaders });
  
  const hostname = request.headers.get("host") || "";
  const isAppDomain = hostname.startsWith("app.");
  const pathname = request.nextUrl.pathname;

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
  
  if (!isProtectedRoute) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", policy);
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
  logger.info("proxy-auth-check", {
    path: request.nextUrl.pathname,
    status: response.status,
    redirectDestination: location ? location.split("?")[0] : undefined,
  });
  return response;
}

export const config = {
  matcher: [{
    source: "/((?!api|_next/static|_next/image|visuals/|favicon.ico|icon.png|apple-icon.png|opengraph-image.png).*)",
    missing: [
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ],
  }],
};

