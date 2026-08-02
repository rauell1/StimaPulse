# Threat Model — SafariCharge V2

Scope: the current multi-tenant application, public/auth APIs, authoritative calculations, signed background workers, reports, and deployment boundaries.

Status labels: **Implemented** · **Partially implemented** · **Deferred** · **Operational**.

| # | Threat | Entry point | Current mitigation | Required follow-up | Status |
|---|---|---|---|---|---|
| T1 | Credential stuffing / brute force | `POST /api/auth/*` | Shared Upstash Redis sliding windows; production fails closed if Redis is absent/unreachable; Neon Auth controls; registration gate | Add provider bot/WAF rules when public registration opens | Implemented |
| T2 | Session theft | Browser cookies | HttpOnly, Secure, SameSite=Strict cookies; HSTS | Re-verify flags on auth SDK upgrades | Implemented |
| T3 | CSRF | Server Actions and auth mutations | SameSite cookies, Better Auth origin checks, Next.js Server Action origin validation, server-side authorization | Preserve origin checks for custom mutating routes | Implemented |
| T4 | XSS | Rendered content | React escaping; no `dangerouslySetInnerHTML`; explicit CSP | The non-nonce App Router policy permits required inline bootstrap scripts; experimental SRI is disabled because a production digest mismatch blocked hydration; reassess nonce CSP before adding UGC or third-party scripts | Implemented for current surface |
| T5 | Open redirect | `next` and callback inputs | `resolveSafeInternalPath` rejects external, protocol-relative, and backslash targets | Apply helper to every future redirect input | Implemented |
| T6 | Clickjacking | All pages | `frame-ancestors 'none'` and `X-Frame-Options: DENY` | None | Implemented |
| T7 | Cross-organization access | Server actions and APIs | Central RBAC policy, resolved memberships, and org-fenced reads/writes | Preserve the data-access boundary for new endpoints | Implemented |
| T8 | SQL injection | Database operations | Parameterized Drizzle/Neon queries; no user-built SQL strings | Maintain query review | Implemented |
| T9 | Unsafe file upload | Future upload API | No upload endpoint is shipped | Private presigned uploads, content validation, malware scanning before adding uploads | Deferred by absent feature |
| T10 | Worker spoofing/replay | QStash routes | Raw-body signature verification with current/next keys; message deduplication; idempotent workers | Rotate signing keys through overlap deployments | Implemented |
| T11 | Secret leakage | Logs, bundle, repository | Ignored env files, server-only secrets, schema validation without value echo, structured redaction | Keep secret scanning/audit gates | Implemented |
| T12 | Expensive calculation abuse | Authoritative-run requests | Per-org quota; persisted jobs; QStash flow control, timeout, retries, and deduplication | Stage load test and tune limits | Implemented; load validation pending |
| T13 | Supply-chain compromise | npm dependencies | Lockfile, pinned overrides, CI audit gate | Resolve high-severity advisories without forced breaking upgrades | Partially implemented |
| T14 | Sensitive data in logs | Server logs | All structured metadata passes `redactSensitive` | Keep logger as the sanctioned sink | Implemented |
| T15 | Error leakage | API and error pages | Client-safe codes/messages, request IDs, no stack traces | Preserve pattern for new workers/routes | Implemented |
| T16 | Private artifact disclosure | Report downloads | Private Blob access; organization authorization before streaming; no public URLs returned | Exercise cross-org download tests in staging | Implemented |

## CORS position

No CORS middleware exists while all clients are same-origin. Any future cross-origin consumer requires a deny-by-default, route-specific allowlist.
