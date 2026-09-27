# Architecture — StimaPulse V2

Authoritative product direction lives in [V2_BLUEPRINT.md](../V2_BLUEPRINT.md). This document records how the current code realizes it and the designs for components that are intentionally not built yet.

## Current system (Implemented)

Single Next.js 16 (App Router, Turbopack) application:

- **Routing/pages** — `src/app`. Marketing page and sign-in are static; workspace is dynamic (session-checked on the server).
- **Authentication** — Neon Auth (`@neondatabase/auth`, Better Auth API). Server integration in `src/lib/auth.ts`; browser client in `src/lib/auth-client.ts`; `/api/auth/[...path]` exposes the handler; `src/proxy.ts` (Next 16 proxy convention) gates `/workspace/:path*`.
- **Features** — `src/features/<feature>` holds components/schemas owned by a product feature. Routes stay thin and import from features.
- **Cross-cutting libraries** — `src/lib/config` (env validation), `src/lib/security` (redirect safety, rate-limit policy), `src/lib/observability` (structured logging + redaction), `src/lib/api` (response envelope, request ids).
- **Server/client boundaries** — pages are server components by default. Interactive forms, charts, tours, and other browser-dependent UI are client components kept below server-owned route and data-loading boundaries.

## Authorization (Implemented)

Authentication (who you are) comes from Neon Auth. Authorization (what you may touch) is application-owned:

- Central `can(actor, action, resource)` policy module; org-scoped operations resolve the organization from the authenticated workspace context.
- Roles per organization membership: `owner`, `admin`, `member`, `viewer`.
- Every server read/write filters by organization id derived from the session — never from client input.
- UI hiding is presentation only; enforcement is server-side.

The membership schema, active-organization selection, audit events, and tenant-isolation integration tests are implemented. See `docs/DATABASE_DESIGN.md` for the persisted model.

## File handling (Implemented, externally configured)

- Uploads go directly to private Vercel Blob storage; the Next.js filesystem does not store user files.
- Upload authorization, size limits, MIME validation, tenant ownership, and background QStash malware scanning are implemented.
- Random object keys, private access, tenant-owned `uploaded_assets` rows, and signed downloads protect stored assets.
- CDN in front of public marketing assets only; user data always served via signed URLs.

## Background work (Implemented provider boundary)

Optimization runs, forecasting, report generation, email, file scanning, and large imports must not run inside a request:

- Job records: id, idempotency key, org id, status (`queued/running/succeeded/failed/cancelled`), progress, timeouts, retry count, dead-letter flag, result reference.
- Per-organization quotas and concurrency caps.
- Provider: Upstash QStash. Production delivery is signed, retried, deduplicated, timeout-bounded, and flow-controlled. Local/test environments use explicit inline execution. Private JSON report artifacts run as a second queue job and are stored in Vercel Blob when enabled.

## Python services (Provider boundary implemented)

The repository includes a Python optimization service and versioned service contracts for optimization, forecasting, and validation. Production activation remains gated on deployed endpoints, ownership, and credentials. Cross-engine fixtures gate acceptance. The browser preview engine remains TypeScript and is always labeled non-authoritative.

## Explicitly rejected for now

- Monorepo/workspaces (no shared package exists yet).
- Rust/Go components (blueprint defers them until measured need).
- Generic CORS middleware, GraphQL, client-side state libraries — no current requirement.
