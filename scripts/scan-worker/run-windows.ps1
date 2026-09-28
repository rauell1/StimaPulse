$ErrorActionPreference = 'Stop'
trap { ('Startup failed: ' + $_.Exception.GetType().Name) | Add-Content -LiteralPath (Join-Path $PSScriptRoot 'startup-errors.log'); exit 1 }
$scanConfig = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'config.json') -Raw | ConvertFrom-Json
$scanSecure = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'token.dpapi') -Raw).Trim() | ConvertTo-SecureString
$scanPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($scanSecure)
try { $env:MALWARE_SCAN_WORKER_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($scanPtr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($scanPtr) }
$env:STIMAPULSE_SCAN_URL = $scanConfig.AppUrl
$scanDaemon = $null
$scanWorker = $null
try {
  $scanUpdater = Start-Process -FilePath (Join-Path $scanConfig.ClamDirectory 'freshclam.exe') -ArgumentList ('--config-file="' + (Join-Path $scanConfig.ClamDirectory 'freshclam.conf') + '"') -WindowStyle Hidden -PassThru
  if (-not $scanUpdater.WaitForExit(120000)) { $scanUpdater.Kill() }
  while ($true) {
    if (-not $scanDaemon -or $scanDaemon.HasExited) {
      $scanDaemon = Start-Process -FilePath (Join-Path $scanConfig.ClamDirectory 'clamd.exe') -ArgumentList ('--config-file="' + (Join-Path $scanConfig.ClamDirectory 'clamd.conf') + '"') -WindowStyle Hidden -PassThru
    }
    if (-not $scanWorker -or $scanWorker.HasExited) {
      $scanWorker = Start-Process -FilePath $scanConfig.Node -ArgumentList ('"' + (Join-Path $PSScriptRoot 'worker.mjs') + '"') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $PSScriptRoot 'worker.log') -RedirectStandardError (Join-Path $PSScriptRoot 'worker-errors.log')
    }
    Start-Sleep -Seconds 30
  }
} finally {
  foreach ($scanProcess in @($scanWorker, $scanDaemon)) { if ($scanProcess -and -not $scanProcess.HasExited) { $scanProcess.Kill() } }
  Remove-Item Env:MALWARE_SCAN_WORKER_TOKEN -ErrorAction SilentlyContinue
}
