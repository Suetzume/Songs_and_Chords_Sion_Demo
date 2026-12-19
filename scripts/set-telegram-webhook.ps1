param(
  [Parameter(Mandatory = $true)]
  [string]$VercelDomain
)

$envFile = Join-Path $PSScriptRoot "..\.env"
if (-not (Test-Path $envFile)) {
  Write-Error "Файл .env не найден. Создайте его из .env.example и укажите TELEGRAM_BOT_TOKEN."
  exit 1
}

$token = $null
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*TELEGRAM_BOT_TOKEN\s*=\s*(.+)\s*$') {
    $token = $Matches[1].Trim('"').Trim("'")
  }
}

if (-not $token) {
  Write-Error "TELEGRAM_BOT_TOKEN не задан в .env"
  exit 1
}

$cleanDomain = $VercelDomain -replace '^https?://', '' -replace '/$', ''
$webhookUrl = "https://$cleanDomain/api/telegram-webhook"

Write-Output "Привязываю Telegram webhook -> $webhookUrl"
$resp = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -ContentType "application/json" -Body (@{ url = $webhookUrl } | ConvertTo-Json)
$resp | ConvertTo-Json -Depth 4
