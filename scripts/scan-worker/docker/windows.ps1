param(
  [ValidateSet('Start', 'Status', 'Stop', 'Update')][string]$Action = 'Start',
  [string]$AppUrl = 'https://stimapulse.com',
  [string]$TokenFile = (Join-Path $env:LOCALAPPDATA 'StimaPulseScanWorker\token.dpapi'),
  # Temporary workaround when local DNS returns a filter page for the app host.
  [string]$PinnedIp = ''
)
$ErrorActionPreference = 'Stop'
$scanCompose = Join-Path $PSScriptRoot 'compose.yml'
$scanFiles = @('-f', $scanCompose)
Get-Command docker -ErrorAction Stop | Out-Null
& docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop with Linux containers, then try again.' }
$scanUri = [Uri]$AppUrl
if ($scanUri.Scheme -ne 'https' -or $scanUri.AbsolutePath -ne '/' -or $scanUri.Query -or $scanUri.Fragment -or $scanUri.UserInfo) { throw 'Use the HTTPS application origin only.' }
if ($PinnedIp) {
  $scanPinned = $null
  if (-not [Net.IPAddress]::TryParse($PinnedIp, [ref]$scanPinned) -or $scanPinned.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork) { throw 'PinnedIp must be one IPv4 address.' }
  $scanFiles += @('-f', (Join-Path $PSScriptRoot 'compose.pin.yml'))
}
# Compose resolves required variables even for ps/down. Dummy values are used only for those read/stop actions.
$scanPreviousUrl = $env:STIMAPULSE_SCAN_URL
$scanPreviousToken = $env:MALWARE_SCAN_WORKER_TOKEN
$scanPreviousHost = $env:STIMAPULSE_SCAN_HOST
$scanPreviousHostIp = $env:STIMAPULSE_SCAN_HOST_IP
try {
  $env:STIMAPULSE_SCAN_URL = $AppUrl
  if ($PinnedIp) {
    $env:STIMAPULSE_SCAN_HOST = $scanUri.Host
    $env:STIMAPULSE_SCAN_HOST_IP = $scanPinned.ToString()
  }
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
      & docker compose @scanFiles pull clamav
      if ($LASTEXITCODE -ne 0) { throw 'ClamAV image update failed.' }
    }
    & docker compose @scanFiles up -d --build --wait --wait-timeout 600
  } elseif ($Action -eq 'Stop') {
    $env:MALWARE_SCAN_WORKER_TOKEN = 'not-used-for-stop'
    & docker compose @scanFiles down
  } else {
    $env:MALWARE_SCAN_WORKER_TOKEN = 'not-used-for-status'
    & docker compose @scanFiles ps
    if ($LASTEXITCODE -ne 0) { throw 'Could not read scanner container status.' }
    & docker compose @scanFiles logs --tail 30 worker
  }
  if ($LASTEXITCODE -ne 0) { throw 'Docker scanner command failed. Use -Action Status to inspect the containers.' }
} finally {
  $env:STIMAPULSE_SCAN_URL = $scanPreviousUrl
  $env:MALWARE_SCAN_WORKER_TOKEN = $scanPreviousToken
  $env:STIMAPULSE_SCAN_HOST = $scanPreviousHost
  $env:STIMAPULSE_SCAN_HOST_IP = $scanPreviousHostIp
}
