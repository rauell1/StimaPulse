# Security Policy

## Reporting

Report suspected vulnerabilities privately to the repository owner. Do not open public issues for security reports. You should receive an acknowledgement within 72 hours.

## Current security posture (verified in code)

- Sessions: HttpOnly, Secure, SameSite=Strict cookies via Neon Auth (`@neondatabase/auth`).
- Transport: HSTS enforced via response headers; auth base URL must be https (validated at startup).
- Headers: nosniff, referrer policy, permissions policy, frame-ancestors 'none' (see `next.config.ts`).
- Secrets: `.env*` is gitignored; no `NEXT_PUBLIC_*` variables exist; environment validation never echoes values; log metadata passes sensitive-field redaction.
- Redirects: user-influenced navigation targets are constrained to same-origin paths (`src/lib/security/redirect.ts`).

## Known gaps (tracked, not hidden)

- No distributed rate limiting yet (interface exists; needs a shared store before abuse-sensitive endpoints ship).
- No full Content-Security-Policy yet (frame-ancestors only); nonce-based CSP is planned.
- Authorization (org-level RBAC) is designed but not implemented — there is no multi-tenant data yet.

See docs/THREAT_MODEL.md for the complete threat register.
