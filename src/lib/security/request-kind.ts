/**
 * Distinguishes React Server Component / Server-Action requests from full
 * document navigations, using the headers Next.js sets. Middleware must not
 * redirect the former to an HTML page (Next error E394); see proxy.ts.
 */
export function isRscOrActionRequest(headers: Headers): boolean {
  // `RSC: 1` on RSC navigations and prefetches; `Next-Action` on Server
  // Actions. Header lookups are case-insensitive per the Headers spec.
  return headers.has("rsc") || headers.has("next-action");
}
