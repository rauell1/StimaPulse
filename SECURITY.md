# Security policy

## Supported versions

Only the version currently deployed from the `main` branch to https://stimapulse.com receives security fixes. Older commits, forks and preview builds are not supported.

## Reporting a vulnerability

This repository is private, so GitHub's public vulnerability reporting is not available. Report the problem privately to the repository owner (GitHub: rauell1) through a channel you already use with them, for example a direct message or email. Do not open an issue, pull request or discussion about it.

Please include:

- what you found and where (URL, route, file or commit),
- the steps to reproduce it,
- the impact you expect (for example data exposure or account takeover),
- any proof-of-concept code, screenshots or logs, with personal data removed.

## What to expect

- **Acknowledgement:** within 3 working days.
- **Assessment:** within 10 working days, with a severity rating and next steps.
- **Fix targets:** critical within 7 days, high within 30 days, medium within 60 days, low within 90 days.
- **Credit:** with your permission, you are credited once the fix is released.

## Scope

In scope:

- the production site at https://stimapulse.com and its API routes,
- the source code and configuration in this repository.

Out of scope:

- vulnerabilities in third-party services this project uses (for example Cloudflare, Neon, Supabase, Resend or GitHub); report those to the provider,
- denial of service, load or volume testing,
- social engineering, phishing or physical attacks,
- missing best-practice headers or reports from automated scanners without a demonstrated impact.

## Safe harbour

Good-faith research that follows this policy is welcome. Do not access, change or delete data that is not yours, do not degrade the service, and stop and report as soon as you reach personal or confidential data. Use test accounts where you can.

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

## For contributors

- Never commit secrets, tokens, connection strings or real personal data. If a secret is committed by mistake, tell the owner at once so it can be rotated; deleting the commit is not enough.
- Add every new environment variable to `.env.example` with a placeholder value, and keep secrets out of variables that reach the browser (`NEXT_PUBLIC_*`, `VITE_*`).
- Treat all request input, webhooks and uploaded files as untrusted.
