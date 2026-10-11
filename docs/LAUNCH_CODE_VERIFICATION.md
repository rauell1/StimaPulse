# StimaPulse launch verification

Code checks are separate from production acceptance. An empty queue or green
provider card does not establish customer-journey or capacity readiness.

## Repeatable code gate

From the repository root with dependencies installed:

```powershell
npm run verify:launch
```

This runs lint (including prohibited punctuation), type checks, unit tests, scanner
and backup tool tests, dependency audit and the production build. It stops on the
first failure and writes `launch-results/code-checks.json`. Private database suites
are deliberately not enabled by this command. The report identifies the tested Git
revision and whether uncommitted files were present. Generated evidence is ignored
by Git and is not a substitute for CI. A supported webpack option is available when
the environment's external node_modules symlink prevents Turbopack builds:

```powershell
$env:LAUNCH_BUILD_WEBPACK = 'true'
npm run verify:launch
Remove-Item Env:LAUNCH_BUILD_WEBPACK
```

GitHub Actions still needs its account billing/spending restriction resolved.
Do not remove checks or weaken branch protection to make blocked CI appear green.

## Database security and migration

Migrations `0036_launch_data_isolation` `0037_launch_scenario_isolation` and `0038_launch_private_records` enable RLS on uploads, reports, audit events,
scenarios, assumptions, calculations and progress. Workspace members can read their own records;
there are no direct authenticated write policies for these server-owned tables.
Scanner verdicts and authoritative results remain controlled by the server. Platform
audit, operational health, identity mapping, alert and API-usage tables have no
client-role policies. Contact lists and M-Pesa credentials/disbursement records are also server-only. The trusted application/database owner continues to operate.
This does not add a client-side database credential or an admin bypass.

Apply the additive migration through the protected database release process, then
run the existing migration-ledger and schema checks against the deployment target.
Do not edit old SQL, rewrite recorded hashes, or run tests against production.
The new integration gate executes with a real `authenticated NOBYPASSRLS` role and
covers owner/viewer reads, outsider denial, forged scan/result denial and platform
record denial. CI installs all migrations into disposable PostgreSQL before testing.

Optional Neon integration suites using `TEST_DATABASE_URL` now refuse the production
endpoint (including its pooler alias) and require a production URL for comparison.
Use a separate test branch, not a second database on the production endpoint.

## Customer acceptance

The required-auth browser gate now selects authentication setup even when credentials
are absent, so missing configuration fails rather than quietly skipping all member
coverage. Existing E2E credentials and database isolation requirements remain in place.
Use ordinary customer identities in a disposable E2E environment and verify:

- Private signup or configured public registration, email verification and recovery.
- Workspace and project creation, saved calculation and professional deliverable.
- Quarantined upload, clean/infected scan handling and document analysis.
- Owner/member/viewer permissions, team invitation and cross-workspace denials.
- Free allowance, Pro activation, payment acknowledgement, expiry and saved-data retention.
- Support submission, confirmation/operational email and explicit failed-job recovery.

Missing provider credentials are prerequisites, not passing acceptance results.
Do not use production customer accounts for destructive acceptance tests.

## Bounded local capacity probe

With the built application running locally and its test database reachable:

```powershell
npm run probe:capacity
```

Defaults: localhost port 3000, 100 requests, 5 concurrent workers, 3-second p95 limit.
Set `CAPACITY_PROBE_URL`, `CAPACITY_REQUESTS`, `CAPACITY_CONCURRENCY` or `CAPACITY_P95_MS`
to adjust within the enforced limits (500 requests, 20 workers). Remote hosts and
redirects are refused. The default checks liveness and database readiness bodies,
not merely HTTP 200. It reports errors, status counts and p50/p95/p99 latency.
`CAPACITY_READINESS=false` explicitly selects liveness-only mode; the output states
that database readiness and calculation capacity are not verified. CI also runs a
small local liveness burst against the real built application.

This probe does not represent a production traffic model. Real-job concurrency,
lease recovery, quotas, tenant writes and plan allowances are exercised separately
by the PostgreSQL integration suites. Provider quotas, workload mixes and end-to-end
processing latency still need pilot observations before mass deployment.

## Disposable local restore drill

For an idle test PostgreSQL container already populated through migrations:

```powershell
$env:RESTORE_TEST_CONTAINER = 'stimapulse-private-invite-tests'
$env:RESTORE_TEST_DATABASE = 'stima_launch_tests'
npm run drill:database
```

Only test-named containers with PostgreSQL bound exclusively to 127.0.0.1 and the
allowlisted test database names are accepted. The tool dumps locally, restores into
a new random database, compares table counts, migration hashes and RLS policies,
checks validated foreign keys, then drops only the database it created. It does not
accept a production Neon source. Run against an idle source; concurrent fixture
writes can legitimately make count comparison fail. Dump bytes are kept in memory.
This proves a local dump/restore path, not Neon point-in-time recovery or recovery of
deleted Blob objects. Use the existing disposable Blob drill and Neon recovery
runbook for those separate capabilities.

## Remaining operational prerequisites

Keep the local scanner PC awake and Docker Desktop running during the pilot.
An always-on scanner, GitHub billing resolution, verified scheduled alerts and
provider-backed recovery/customer acceptance remain operator responsibilities.
Do not describe these as solved by the passing code checks.
