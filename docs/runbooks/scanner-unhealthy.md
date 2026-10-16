# Runbook: upload scanner unhealthy

**Severity:** SEV2 while customers are uploading documents; SEV3 otherwise.
Uploads are quarantined safely while the scanner is down, so this is an
availability problem, not a security one.

## How you notice

- Customers report uploaded documents stuck as pending or quarantined.
- Alert emails or `/api/operations/status` report
  `scanner_offline_with_pending_files`, `scanner_engine_unavailable`,
  `scanner_reporting_errors`, `scanner_definitions_stale`, `overdue_scans`,
  `recent_failed_scans` or `scanner_health_details_missing`.
- On the Windows worker, a toast notification and an entry in
  `notifications.log`.

## Confirm

1. Check `/api/operations/status` and the Admin hub Environment Health page for
   the scanner's last heartbeat and reason codes.
2. On the scanner host, check that the worker and ClamAV are running.

## First response

- **Host off or asleep** (the Windows PC): switch it on and sign in. The worker
  resumes and processes the queue.
- **Engine unavailable:** restart ClamAV (`clamd`) or the scanner containers.
- **Definitions stale:** let freshclam update, or restart the ClamAV container
  so it fetches new definitions.

Never release quarantined files manually to work around the scanner.

## Fix

Follow [MALWARE_SCAN_WORKER.md](../MALWARE_SCAN_WORKER.md) for the Windows
setup, or EXTERNAL_USER_LAUNCH.md for the always-on Docker Compose host:

```sh
docker compose -f scripts/scan-worker/docker/compose.yml up -d --build
```

The long-term fix for repeated outages is moving the scanner from the personal
PC to an always-on host with at least 3 GB of RAM for ClamAV, plus external
supervision of unhealthy containers.

## Verify recovery

- `/api/operations/status` no longer lists scanner reasons.
- Upload a harmless test PDF in a test workspace and confirm it becomes
  available; pending customer files clear.

## Close

Record how long uploads were held and the cause.
