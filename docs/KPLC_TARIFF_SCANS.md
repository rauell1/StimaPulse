# Twice-monthly KPLC tariff scans

StimaTracker is the trusted source. A successful scan automatically publishes a
complete, validated nine-class base-price schedule. No manual approval is needed.
The tariff picker and tariff API read published versions from the database.
Saved assessments and reports are not rewritten: apply a current tariff before
running a new calculation if you want to update an existing assessment.

Missing classes, ambiguous tables, malformed amounts, wrong demand-charge units,
future or regressing effective dates, HTTP failures and persistence failures do
not replace published prices. These checks guard against scraper failures, not
against the user's choice of trusted source.

## cron-job.org setup

After deploying this branch, create a job in your cron-job.org account:

- URL: `https://energymonitoringdashboard.vercel.app/api/cron/scan-kplc-tariffs`
- Method: GET
- Header: `Authorization: Bearer YOUR_CRON_SECRET`
- Time zone: `Africa/Nairobi`
- Custom schedule: minute 0, hour 6, days of month 1 and 16, every month.
- Enable failure notifications and recovery notifications.
- Set the same strong `CRON_SECRET` in Vercel Production, then redeploy.

Keep the secret out of URLs, logs, screenshots and version control. Test the job
before enabling its schedule; it must return HTTP 200 JSON. A 401 means the
header does not match; 503 means configuration, source access or persistence
failed. Never accept a login page, bot challenge or redirect as a successful scan.
Do not add a duplicate Vercel cron for this endpoint.

## Verify in seconds

1. In cron-job.org choose **Test run**.
2. Require HTTP 200 **JSON** with `job: "kplc-tariff-sync"`, `status: "ok"`, a
   `runId` and `tariffCount: 9`. HTTP 200 HTML is not success.
3. Open `/workspace/electricity-prices` in the app and refresh. The last successful
   check must advance. Current published prices appear below the status.
4. Or open the read-only JSON status URL in your browser:
   `https://energymonitoringdashboard.vercel.app/api/cron/scan-kplc-tariffs/status`.
   Its `lastRunId` should match the test response, and `healthy` should be `true`.

For a command-line check (no secret needed):

```powershell
npm run cron:kplc:verify
```

To trigger a scan and verify its stored proof, with `CRON_SECRET` securely stored
in `.env.local` and matching Vercel Production:

```powershell
node --env-file=.env.local --import tsx scripts/check-kplc-cron.ts --run
```

`PRODUCTION_URL` optionally targets a different HTTPS app. The verifier rejects
HTML, redirects, generic health JSON, partial results and stale successes. A
passing endpoint test does **not** verify that the external schedule is enabled;
confirm that separately in cron-job.org.

## Monthly charges and source compatibility

Base rates and monthly charges have separate dates. If a complete dated monthly
table is unavailable in the downloaded HTML, the scan updates base rates only
and retains the previously published monthly charges (initially August 2026).
It returns `monthlyChargesUpdated: false` and displays that older bill month in
the app. It does not mislabel old FCC, forex or inflation charges as current.

The base adapter targets the labels visible in the supplied StimaTracker PDF:
the current-schedule effective month, Tariff, Energy charge (per kWh), Demand
charge (per kVA), and Regular/TOU prices. Hour windows remain the application's
existing modelling convention; this change does not verify TOU eligibility or
change dispatch or demand-charge modelling.

The optional monthly adapter requires a table caption `Monthly surcharges MONTH
YEAR` (or `Monthly bill adjustments MONTH YEAR`) and Charge/Rate/Unit rows for
FCC, FERFA, INFA, ERC, WARMA, REP and VAT. This is a provisional format adapter,
**not verified against live StimaTracker HTML**. Charges available only via
JavaScript are not scraped. Live source inspection is needed to complete that
adapter; do not consider current monthly bill updates verified yet.

## Persistence and monitoring

Price changes create immutable versions in `regional_presets` under slug
`stimatracker-kplc-tariffs`. Price hashes exclude fetch timestamps and layout, so
unchanged rates refresh success proof without creating duplicate versions.
Stored profiles identify approval as `trusted_source`, not human review.

The durable heartbeat component `kplc-tariff-scan` records attempt IDs, failures
and the last successful check. A database lease prevents concurrent scans;
abandoned leases expire after two minutes. Price publication and the successful
heartbeat update are one atomic database statement. A replaced worker cannot
publish. Failed scans retain the prior price version and last successful date.
Status becomes overdue after 18 days without success. The operations monitor
also flags failures/overdue scans once this component has reported.

The public status endpoint exposes only global scan metadata, never secrets,
tenant data or raw HTML. It is read-only and never triggers a source fetch.
When database access is unavailable, the picker explicitly labels bundled
fallback prices rather than claiming a live update.

No new database migration is required. The scheduler must be created externally;
adding this endpoint does not itself activate a cron-job.org job. Source access
was blocked by the development environment's network policy (HTTP CONNECT 403).
Live parser, database publication and production cron verification remain
unverified until access is configured and this branch is deployed.
