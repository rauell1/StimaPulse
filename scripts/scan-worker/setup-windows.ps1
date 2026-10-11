param(
  [Parameter(Mandatory=$true)][string]$AppUrl,
  [string]$ClamDirectory = 'C:\ClamAV\clamav-1.5.4.win.x64',
  [string]$TokenFile
)
$ErrorActionPreference = 'Stop'
$scanUri = [Uri]$AppUrl
if ($scanUri.Scheme -ne 'https' -or $scanUri.AbsolutePath -ne '/' -or $scanUri.Query -or $scanUri.UserInfo) { throw 'Use your HTTPS application origin only.' }
$scanNode = (Get-Command node.exe -ErrorAction Stop).Source
foreach ($scanBinary in @('clamd.exe','freshclam.exe','clamscan.exe')) {
  if (-not (Test-Path -LiteralPath (Join-Path $ClamDirectory $scanBinary))) { throw "Missing $scanBinary" }
}
$scanRoot = Join-Path $env:LOCALAPPDATA 'StimaPulseScanWorker'
New-Item -ItemType Directory -Path $scanRoot -Force | Out-Null
$scanIdentity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $scanRoot /grant:r "$($scanIdentity):(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" /inheritance:r | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict the worker directory permissions.' }
$scanSecret = if ($TokenFile) { (Get-Content -LiteralPath $TokenFile -Raw).Trim() | ConvertTo-SecureString } else { Read-Host 'Paste the same MALWARE_SCAN_WORKER_TOKEN saved in Vercel (64+ characters)' -AsSecureString }
$scanPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($scanSecret)
try {
  if ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($scanPtr).Length -lt 64) { throw 'Token must be at least 64 characters.' }
} finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($scanPtr) }
$scanSecret | ConvertFrom-SecureString | Set-Content -LiteralPath (Join-Path $scanRoot 'token.dpapi') -Encoding ASCII
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'worker.mjs'), (Join-Path $PSScriptRoot 'clamd.mjs'), (Join-Path $PSScriptRoot 'health.mjs'), (Join-Path $PSScriptRoot 'notify-windows.ps1'), (Join-Path $PSScriptRoot 'run-windows.ps1') -Destination $scanRoot -Force
@{ AppUrl=$AppUrl; ClamDirectory=$ClamDirectory; Node=$scanNode } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $scanRoot 'config.json') -Encoding UTF8
# Reject encrypted and over-limit files instead of treating incomplete scans as clean.
@"
DatabaseDirectory C:\ClamAV\database
TCPAddr 127.0.0.1
TCPSocket 3310
StreamMaxLength 25M
MaxScanTime 120000
AlertExceedsMax yes
AlertEncrypted yes
"@ | Set-Content -LiteralPath (Join-Path $ClamDirectory 'clamd.conf') -Encoding ASCII
$scanRunner = Join-Path $scanRoot 'run-windows.ps1'
# Freshclam needs its own configuration; a scheduled executable alone cannot update definitions.
$scanFreshConfig = Join-Path $ClamDirectory 'freshclam.conf'
if (-not (Test-Path -LiteralPath $scanFreshConfig)) {
  @"
DatabaseDirectory C:\ClamAV\database
DatabaseMirror database.clamav.net
TestDatabases yes
Checks 24
"@ | Set-Content -LiteralPath $scanFreshConfig -Encoding ASCII
}
New-Item -ItemType Directory -Path 'C:\ClamAV\database' -Force | Out-Null
$scanAction = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') -WorkingDirectory (Join-Path $env:SystemRoot 'System32') -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -File `"$scanRunner`""
$scanTrigger = New-ScheduledTaskTrigger -AtLogOn -User $scanIdentity
$scanPrincipal = New-ScheduledTaskPrincipal -UserId $scanIdentity -LogonType Interactive -RunLevel Limited
$scanSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'StimaPulse Scan Worker' -Action $scanAction -Trigger $scanTrigger -Principal $scanPrincipal -Settings $scanSettings -Force | Out-Null
$scanUpdate = New-ScheduledTaskAction -Execute (Join-Path $ClamDirectory 'freshclam.exe') -Argument ('--config-file="' + (Join-Path $ClamDirectory 'freshclam.conf') + '"') -WorkingDirectory $ClamDirectory
Register-ScheduledTask -TaskName 'StimaPulse Virus Definitions' -Action $scanUpdate -Trigger (New-ScheduledTaskTrigger -Daily -At '09:00') -Principal $scanPrincipal -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries) -Force | Out-Null
Write-Host 'Installed for this Windows user. Stop your manually running clamd window before starting the task.'
Write-Host "Then run: Start-ScheduledTask -TaskName 'StimaPulse Scan Worker'"
Write-Host 'This pilot runs after sign-in, not while signed out. The PC must remain awake and online.'
