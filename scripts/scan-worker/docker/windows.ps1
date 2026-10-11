param(
  [ValidateSet('Start', 'Status', 'Stop', 'Update')][string]$Action = 'Start',
  [string]$AppUrl = 'https://energymonitoringdashboard.vercel.app',
  [string]$TokenFile = (Join-Path $env:LOCALAPPDATA 'StimaPulseScanWorker\token.dpapi')
)
$ErrorActionPreference = 'Stop'
$scanCompose = Join-Path $PSScriptRoot 'compose.yml'
Get-Command docker -ErrorAction Stop | Out-Null
& docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop with Linux containers, then try again.' }
$scanUri = [Uri]$AppUrl
if ($scanUri.Scheme -ne 'https' -or $scanUri.AbsolutePath -ne '/' -or $scanUri.Query -or $scanUri.Fragment -or $scanUri.UserInfo) { throw 'Use the HTTPS application origin only.' }
# Compose resolves required variables even for ps/down. Dummy values are used only for those read/stop actions.
$scanPreviousUrl = $env:STIMAPULSE_SCAN_URL
$scanPreviousToken = $env:MALWARE_SCAN_WORKER_TOKEN
try {
  $env:STIMAPULSE_SCAN_URL = $AppUrl
  if ($Action -in @('Start', 'Update')) {
    $scanTask = Get-ScheduledTask -TaskName 'StimaPulse Scan Worker' -ErrorAction SilentlyContinue
    if ($scanTask -and $scanTask.State -eq 'Running') { throw 'Stop the Windows scan worker and its child processes before starting the Docker worker. See docs/MALWARE_SCAN_WORKER.md.' }
    if (-not $env:MALWARE_SCAN_WORKER_TOKEN) {
      $scanSecret = if (Test-Path -LiteralPath $TokenFile) {
        (Get-Content -LiteralPath $TokenFile -Raw).Trim() | ConvertTo-SecureString
      } else { Read-Host 'Enter the existing MALWARE_SCAN_WORKER_TOKEN from Vercel (not a new token)' -AsSecureString }
      $scanPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($scanSecret)
      try { $env:MALWARE_SCAN_WORKER_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($scanPtr) }
      finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($scanPtr) }
    }
    if ($env:MALWARE_SCAN_WORKER_TOKEN.Length -lt 64) { throw 'The scanner token must contain at least 64 characters.' }
    if ($Action -eq 'Update') {
      & docker compose -f $scanCompose pull clamav
      if ($LASTEXITCODE -ne 0) { throw 'ClamAV image update failed.' }
    }
    & docker compose -f $scanCompose up -d --build --wait --wait-timeout 600
  } elseif ($Action -eq 'Stop') {
    $env:MALWARE_SCAN_WORKER_TOKEN = 'not-used-for-stop'
    & docker compose -f $scanCompose down
  } else {
    $env:MALWARE_SCAN_WORKER_TOKEN = 'not-used-for-status'
    & docker compose -f $scanCompose ps
    if ($LASTEXITCODE -ne 0) { throw 'Could not read scanner container status.' }
    & docker compose -f $scanCompose logs --tail 30 worker
  }
  if ($LASTEXITCODE -ne 0) { throw 'Docker scanner command failed. Use -Action Status to inspect the containers.' }
} finally {
  $env:STIMAPULSE_SCAN_URL = $scanPreviousUrl
  $env:MALWARE_SCAN_WORKER_TOKEN = $scanPreviousToken
}
