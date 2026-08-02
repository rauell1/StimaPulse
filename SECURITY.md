# Security Policy

## Reporting

Report suspected vulnerabilities privately to the repository owner. Do not open public issues for security reports. You should receive an acknowledgement within 72 hours.

## Current security posture (verified in code)

- Sessions: HttpOnly, Secure, SameSite=Strict cookies via Neon Auth (`@neondatabase/auth`).
- Transport: HSTS is enforced; the auth base URL must use HTTPS.
- Headers: explicit Content Security Policy with inline Next.js bootstrap support, platform-managed Next.js asset caching, nosniff, strict referrer policy, permissions policy, and framing denial.
- Secrets: `.env*` is ignored; no `NEXT_PUBLIC_*` secrets exist; environment validation never echoes values; logs redact sensitive fields.
- Redirects: user-influenced navigation targets are constrained to same-origin paths (`src/lib/security/redirect.ts`).
- Abuse controls: production auth, newsletter, and assistant endpoints use shared Upstash Redis sliding windows and fail closed if the store is unavailable.
- Authorization: organization RBAC and org-fenced queries are implemented centrally and covered by policy and isolation tests.
- Jobs: QStash worker deliveries require a valid rotating signature and run workers are idempotent.

## Known gaps (tracked, not hidden)

- Bot classification/WAF rules remain an operational deployment control beyond application rate limiting.
- File-upload scanning remains deferred because no upload endpoint ships today.
- Third-party numerical validation and reviewed regional tariff presets remain product-validation work, not application-security controls.

See `docs/THREAT_MODEL.md` for the complete threat register.
