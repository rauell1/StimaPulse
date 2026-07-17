/**
 * Distinguishes React Server Component / Server-Action requests from full
 * document navigations, using the headers Next.js sets. Middleware must not
 * redirect the former to an HTML page (Next error E394); see proxy.ts.
 *
 * Verified in production: a Server-Action request (`Next-Action`) bypasses
 * the middleware and reaches Next's action handler; a plain document
 * navigation does not. The `RSC` header can be stripped from untrusted
 * inbound requests at the edge, so `next-router-prefetch` /
 * `next-router-state-tree` are also matched — genuine RSC navigations and
 * prefetches carry at least one of these.
 */
const RSC_OR_ACTION_HEADERS = [
  "rsc",
  "next-action",
  "next-router-prefetch",
  "next-router-state-tree",
] as const;

export function isRscOrActionRequest(headers: Headers): boolean {
  return RSC_OR_ACTION_HEADERS.some((name) => headers.has(name));
}
