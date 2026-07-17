# Scalability — failure modes at ~10,000 users

**Status: Proposed analysis.** The product currently has no expensive endpoints; this records the risks the next milestones must design against, per the audit requirement.

| # | Failure mode | Trigger | Observable symptoms | Mitigation | Verification | Tradeoff |
|---|---|---|---|---|---|---|
| 1 | Expensive optimization requests run synchronously | Users launch server sizing runs from Plan | Function timeouts (300 s cap), p95 latency spikes, runaway compute bill | Queue every authoritative run (job records per ARCHITECTURE.md); per-org concurrency caps and quotas; browser preview stays local | Load test: 100 concurrent run submissions must enqueue < 500 ms each | Queue infra + status UI to build |
| 2 | Auth endpoint abuse (stuffing/bot signups) | Public `/api/auth/*` | Elevated 401s, provider throttling, junk accounts | Edge rate limiting (shared store) keyed IP+identifier; bot protection (e.g. Vercel WAF/BotID); rely on + verify Neon Auth lockouts | Replay k6 credential-stuffing scenario against staging | Some friction for shared-IP users (NAT'd campuses) |
| 3 | Connection exhaustion against Postgres | Serverless burst → many concurrent connections | `too many connections`, cascading 500s | Pooled `DATABASE_URL` (PgBouncer) for app traffic; unpooled only for migrations; single shared driver instance per runtime | Burst test 500 concurrent dashboard loads on a staging branch | Pooler limits on transaction-mode features (prepared statements) |
| 4 | Unbounded result sets on dashboards | Org accumulates thousands of scenarios/runs | Slow pages, memory pressure, egress cost | Cursor pagination with server-enforced max page size; indexes per DATABASE_DESIGN.md; aggregate counts precomputed | EXPLAIN ANALYZE on seeded 100k-row dataset | Pagination UI complexity |
| 5 | Synchronous report/export generation | PDF/report downloads from Projects | Long-held function instances, timeouts, duplicate clicks re-render same report | Generate in background jobs, store in object storage, serve signed URLs; idempotency keys dedupe repeat requests | Generate 50 concurrent reports in staging; verify no request > 10 s | Users wait via progress UI instead of instant download |

Secondary risks tracked: file-upload bandwidth (presigned direct-to-storage keeps it off the app), third-party provider limits (Neon Auth request quotas — confirm plan limits before launch), repeated dashboard queries (candidate for per-region runtime cache once real).
