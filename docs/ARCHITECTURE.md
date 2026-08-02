# Architecture — SafariCharge V2

Authoritative product direction lives in [V2_BLUEPRINT.md](../V2_BLUEPRINT.md). This document records how the current code realizes it and the designs for components that are intentionally not built yet.

## Current system (Implemented)

Single Next.js 16 (App Router, Turbopack) application:

- **Routing/pages** — `src/app`. Marketing page and sign-in are static; workspace is dynamic (session-checked on the server).
- **Authentication** — Neon Auth (`@neondatabase/auth`, Better Auth API). Server integration in `src/lib/auth.ts`; browser client in `src/lib/auth-client.ts`; `/api/auth/[...path]` exposes the handler; `src/proxy.ts` (Next 16 proxy convention) gates `/workspace/:path*`.
- **Features** — `src/features/<feature>` holds components/schemas owned by a product feature. Routes stay thin and import from features.
- **Cross-cutting libraries** — `src/lib/config` (env validation), `src/lib/security` (redirect safety, rate-limit policy), `src/lib/observability` (structured logging + redaction), `src/lib/api` (response envelope, request ids).
- **Server/client boundaries** — pages are server components by default; only `auth-form.tsx` and `sign-out-button.tsx` are client components, and both sit at the leaf of the tree.

## Authorization design (Proposed — blocked on schema)

Authentication (who you are) comes from Neon Auth. Authorization (what you may touch) will be application-owned:

- Central `can(actor, action, resource)` policy module; **no route may query org-scoped tables without passing through it**.
- Roles per organization membership: `owner`, `admin`, `member`, `viewer`.
- Every server read/write filters by organization id derived from the session — never from client input.
- UI hiding is presentation only; enforcement is server-side.

See docs/DATABASE_DESIGN.md for the schema this binds to.

## File handling (Proposed — no storage provider selected)

- Presigned uploads direct to object storage (Vercel Blob or S3-compatible); the Next.js filesystem never stores user files.
- Limits: size cap per plan, MIME allowlist, content-sniffing validation independent of extension, malware-scan hook before the object becomes readable.
- Random (UUID) object keys, private by default, tenant-owning row in `uploaded_assets`, signed time-limited download URLs, lifecycle deletion policy.
- CDN in front of public marketing assets only; user data always served via signed URLs.

## Background work (Implemented provider boundary)

Optimization runs, forecasting, report generation, email, file scanning, and large imports must not run inside a request:

- Job records: id, idempotency key, org id, status (`queued/running/succeeded/failed/cancelled`), progress, timeouts, retry count, dead-letter flag, result reference.
- Per-organization quotas and concurrency caps.
- Provider: Upstash QStash. Production delivery is signed, retried, deduplicated, timeout-bounded, and flow-controlled. Local/test environments use explicit inline execution. Private JSON report artifacts run as a second queue job and are stored in Vercel Blob when enabled.

## Python services (Deferred per blueprint)

Optimization/forecasting/validation join as separate Python services once the versioned calculation contract (blueprint milestone 3) exists. Cross-engine fixture tests gate acceptance. Browser preview engine remains TypeScript and is always labeled non-authoritative.

## Explicitly rejected for now

- Monorepo/workspaces (no shared package exists yet).
- Rust/Go components (blueprint defers them until measured need).
- Generic CORS middleware, GraphQL, client-side state libraries — no current requirement.
