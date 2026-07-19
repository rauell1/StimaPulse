# Threat Model — SafariCharge V2

Scope: the current application (marketing page, Neon Auth sign-in, protected workspace shell, health endpoints). Threats against not-yet-built components are recorded so mitigations land with the feature, not after it.

Status labels: **Implemented** · **Partially implemented** · **Proposed** · **Deferred** · **Blocked**.

| # | Threat | Asset | Entry point | Failure mode | Current mitigation | Required mitigation | Verification | Status |
|---|---|---|---|---|---|---|---|---|
| T1 | Credential stuffing / brute force | User accounts | `POST /api/auth/*` | Account takeover | Edge & route rate limiting (sign up 5 req/15min, auth 10 req/min per IP); Neon Auth server-side controls; schema validation | Bounded IP rate limiting at app edge; bind to shared Redis store when multi-instance distribution needed | Unit tests + HTTP 429 verification | Implemented (in-memory rate limiters active on `/api/auth/*` sign-up, sign-in, newsletter, and assistant endpoints) |
| T2 | Session theft | Session cookies | Browser | Impersonation | Cookies HttpOnly + Secure + SameSite=Strict (verified in `@neondatabase/auth` 0.4.2 source); HSTS header | Keep; re-verify flags on SDK upgrades | `curl -I` + package source inspection | Implemented |
| T3 | CSRF on auth endpoints | Session state | Cross-site form/fetch | Forged state changes | SameSite=Strict blocks cross-site cookie sends; Better Auth origin checks | Confirm origin validation when custom mutating APIs are added | Manual cross-origin request test | Implemented for current surface |
| T4 | XSS | Session, user data | Rendered content | Script injection | React escaping; no `dangerouslySetInnerHTML` anywhere (verified by grep); no user-generated content rendered yet | Nonce-based CSP once UGC exists | grep + CSP evaluator | Partially implemented — full CSP **Deferred** (needs nonce plumbing via proxy; wrong CSP breaks hydration/OAuth) |
| T5 | Open redirect | Users' trust | `?next=` param, OAuth callbackURL | Phishing hop through our domain | `resolveSafeInternalPath` rejects external/protocol-relative/backslash targets | Keep; apply to every future redirect input | 7 unit tests | Implemented |
| T6 | Clickjacking | Auth forms | Framed page | UI redressing | `frame-ancestors 'none'` + `X-Frame-Options: DENY` | — | Header check | Implemented |
| T7 | Broken access control / cross-org data access | Project data | Future APIs | Tenant data leak | Workspace requires server-checked session; no org data exists yet | Central authorization module enforcing org membership on every server read/write (see DATABASE_DESIGN.md) | Policy unit tests + integration tests | Proposed — blocked on schema |
| T8 | Injection (SQL) | Database | Future APIs | Data breach | No SQL in codebase | Parameterized queries only (Drizzle/neon driver); no string-built SQL | Code review + lint rule | Proposed |
| T9 | Unsafe file upload | Storage, users | Future upload API | Malware distribution, path traversal | N/A — no uploads | Presigned object-storage uploads, MIME+content validation, random keys, private-by-default (ARCHITECTURE.md) | Integration tests | Deferred — no storage provider |
| T10 | Webhook spoofing | App state | Future webhook routes | Forged events | N/A — no webhooks | Raw-body signature verification, timestamp tolerance, constant-time compare, replay cache | Provider test fixtures | Blocked — no provider exists; do not invent secrets |
| T11 | Secret leakage | Credentials | Logs, client bundle, repo | Full compromise | `.env*` gitignored; no `NEXT_PUBLIC_*` vars; log redaction (`lib/observability/redact.ts`); env errors never echo values | Secret scanning in CI | Unit tests + grep | Implemented for current surface |
| T12 | DoS / expensive calculation abuse | Compute budget | Future optimization APIs | Cost blowout, outage | Static pages cheap; no expensive endpoints yet | Per-org quotas + queue with timeouts for server calculations | Load test | Proposed |
| T13 | Supply-chain compromise | Build | npm deps | Malicious code | Lockfile committed; `overrides` pins `better-auth` 1.6.13 and `postcss`; 0 audit vulnerabilities at install | CI `npm audit` gate; Dependabot/Renovate | `npm audit` | Partially implemented |
| T14 | Sensitive info in logs | User privacy | Server logs | Credential/PII exposure | All log metadata passes `redactSensitive`; Neon Auth SDK logs routed through it | Keep the logger as the only sanctioned sink | 5 redaction unit tests | Implemented |
| T15 | Error-message information leakage | Internals | Error responses/pages | Recon for attackers | Error boundaries show digest only; `apiError` returns code+message+requestId, never stacks; readiness reports pass/fail only | Keep pattern for all future routes | Manual + code review | Implemented |

## CORS position

No CORS middleware exists and none should be added while all clients are same-origin. If a cross-origin consumer appears, add a deny-by-default, route-specific allowlist on that route only.
