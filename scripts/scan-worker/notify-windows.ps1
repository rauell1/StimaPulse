# Local notification for the StimaPulse scan worker. Invoked by worker.mjs as:
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File notify-windows.ps1 <attention|recovered> <message>
# Always appends to notifications.log; shows a Windows toast for the signed-in user when possible.
param([Parameter(Mandatory)][ValidateSet('attention','recovered')][string]$State, [Parameter(Mandatory)][string]$Message)
$ErrorActionPreference = 'Stop'
$line = '{0} {1} {2}' -f (Get-Date).ToUniversalTime().ToString('o'), $State, $Message
Add-Content -LiteralPath (Join-Path $PSScriptRoot 'notifications.log') -Value $line
try {
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
  $texts = $template.GetElementsByTagName('text')
  $title = if ($State -eq 'attention') { 'StimaPulse scanner needs attention' } else { 'StimaPulse scanner recovered' }
  [void]$texts.Item(0).AppendChild($template.CreateTextNode($title))
  [void]$texts.Item(1).AppendChild($template.CreateTextNode($Message))
  $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($template))
} catch {
  Add-Content -LiteralPath (Join-Path $PSScriptRoot 'notifications.log') -Value ('{0} toast_unavailable {1}' -f (Get-Date).ToUniversalTime().ToString('o'), $_.Exception.GetType().Name)
}
