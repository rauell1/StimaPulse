import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { isRscOrActionRequest } from "@/lib/security/request-kind";

/**
 * Route protection for /workspace.
 *
 * The Neon Auth middleware redirects unauthenticated requests to the HTML
 * sign-in page with a 307. That is correct for full document navigations
 * (the browser just follows it), but for React Server Component
 * navigations, prefetches, and Server Actions the client router expects an
 * RSC response — an HTML redirect makes Next throw error E394 ("An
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
  if (isRscOrActionRequest(request.headers)) {
    return NextResponse.next();
  }
  return authMiddleware(request);
}

export const config = { matcher: ["/workspace/:path*"] };
