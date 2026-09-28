# Recovery and operations evidence procedure

Status: UNVERIFIED until actual provider records and drill results are attached. No production restoration is authorized. Do not infer backup coverage from Neon being in use.

## Backup and restore drill

1. Record the production database project/branch identifier, provider plan, configured history/backup window, last recoverable timestamp, storage backup policy and owner. Use read-only provider access; redact credentials.
2. Confirm a disposable target is available within existing free capacity. Never create a paid resource. Record source and target identifiers and require that they differ before any restore.
3. Restore a selected timestamp to that disposable target. Record start/end times, achieved recovery point and elapsed recovery time. Do not connect the production app to it.
4. Run migration/schema checks against the target; compare counts and foreign-key integrity for organizations, memberships, projects, runs, reports and uploads. Use synthetic test fixtures for document downloads and tenant checks. Verify Blob recovery separately: a database restore does not restore deleted objects.
5. Record failures, measured RPO/RTO and sign-off. Dispose only of the explicitly identified test target after evidence is saved. Backup retention, Blob backup coverage and this drill are currently unverified.

## Application rollback

Record the last known healthy deployment URL and commit before release. In the existing Vercel project, inspect that deployment and use the deployment dashboard rollback (or verified CLI rollback command) to restore the production alias. Then verify /api/health reports the selected commit, /api/ready, sign-in, workspace reads and a disposable report/download. Do not run database down-migrations automatically. Migration 0026 adds an analysis attempt counter; old code ignores the column, so application rollback can leave it in place. Never roll back to simulated scanning or remove quarantine controls. Keep the scan-worker token unchanged.

## Operational signals and response

- /api/health is process liveness, not dependency or scanner health. /api/ready checks configured readiness; external uptime monitoring and notification delivery still require setup and a witnessed failure drill.
- Failed daily-maintenance tasks return HTTP 503. Inspect task status; fix Blob/API/database access and rerun only after identifying affected tombstones. Files remain referenced if storage deletion fails.
- Watch document-analysis-failed, distributed rate limit unavailable, and scan-worker failures. The admin health page distinguishes configuration presence from service availability.
- Scanner queue older than 10 minutes: check the user's signed-in Windows task, network and ClamAV definitions. Keep files quarantined. An always-on scanner and delivered queue-age alert are launch prerequisites.
- Analysis abandoned beyond 240 seconds: the UI offers a retry; three total database-backed attempts are allowed. On exhaustion, investigate the provider before any administrative reset. A redeploy does not reset attempts.
- Alert routing: owner must supply/verify recipient and monitoring service. No notification was sent or monitor provisioned during this audit. Support and privacy inbox delivery must be tested with an authorized disposable inbox.

## Live acceptance evidence still required

Use two disposable verified accounts in separate organizations. Save HTTP method, route, status, timestamp and fixture IDs (never cookies) for changed-ID attempts against projects, files, extraction and reports. Repeat while organization A is suspended and after role revocation/session logout. Run the complete signup, workspace, upload, scan, analysis, Auto-fill, calculation, save and report journey, including provider failure, interrupted analysis and duplicate clicks. Keep billing disabled. A skipped test is UNVERIFIED.
