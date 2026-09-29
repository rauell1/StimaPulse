$ErrorActionPreference = 'Stop'
trap { ('Startup failed: ' + $_.Exception.GetType().Name) | Add-Content -LiteralPath (Join-Path $PSScriptRoot 'startup-errors.log'); exit 1 }
$scanConfig = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'config.json') -Raw | ConvertFrom-Json
$scanSecure = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'token.dpapi') -Raw).Trim() | ConvertTo-SecureString
$scanPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($scanSecure)
try { $env:MALWARE_SCAN_WORKER_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($scanPtr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($scanPtr) }
$env:STIMAPULSE_SCAN_URL = $scanConfig.AppUrl
# Local-only alerting: toast + notifications.log on healthy/unhealthy transitions; status.json for inspection.
$env:STIMAPULSE_NOTIFY_COMMAND = Join-Path $PSHOME 'powershell.exe'
$env:STIMAPULSE_NOTIFY_ARGS = ConvertTo-Json -Compress @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'notify-windows.ps1'))
$env:STIMAPULSE_STATUS_FILE = Join-Path $PSScriptRoot 'status.json'
$scanDaemon = $null
$scanWorker = $null
try {
  $scanUpdater = Start-Process -FilePath (Join-Path $scanConfig.ClamDirectory 'freshclam.exe') -ArgumentList ('--config-file="' + (Join-Path $scanConfig.ClamDirectory 'freshclam.conf') + '"') -WindowStyle Hidden -PassThru
  if (-not $scanUpdater.WaitForExit(120000)) { $scanUpdater.Kill() }
  while ($true) {
    if (-not $scanDaemon -or $scanDaemon.HasExited) {
      if ($scanDaemon) { ('{0} clamd exited; restarting' -f (Get-Date).ToUniversalTime().ToString('o')) | Add-Content -LiteralPath (Join-Path $PSScriptRoot 'supervisor.log') }
      $scanDaemon = Start-Process -FilePath (Join-Path $scanConfig.ClamDirectory 'clamd.exe') -ArgumentList ('--config-file="' + (Join-Path $scanConfig.ClamDirectory 'clamd.conf') + '"') -WindowStyle Hidden -PassThru
    }
    if (-not $scanWorker -or $scanWorker.HasExited) {
      if ($scanWorker) { ('{0} worker exited with code {1}; restarting' -f (Get-Date).ToUniversalTime().ToString('o'), $scanWorker.ExitCode) | Add-Content -LiteralPath (Join-Path $PSScriptRoot 'supervisor.log') }
      $scanWorker = Start-Process -FilePath $scanConfig.Node -ArgumentList ('"' + (Join-Path $PSScriptRoot 'worker.mjs') + '"') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $PSScriptRoot 'worker.log') -RedirectStandardError (Join-Path $PSScriptRoot 'worker-errors.log')
    }
    Start-Sleep -Seconds 30
  }
} finally {
  foreach ($scanProcess in @($scanWorker, $scanDaemon)) { if ($scanProcess -and -not $scanProcess.HasExited) { $scanProcess.Kill() } }
  Remove-Item Env:MALWARE_SCAN_WORKER_TOKEN -ErrorAction SilentlyContinue
}
