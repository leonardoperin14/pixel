param(
  [string]$OutputDirectory = ""
)

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if (-not $OutputDirectory) {
  $OutputDirectory = Join-Path $repositoryRoot "backups"
}
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd-HHmmssZ")
$databaseBackup = Join-Path $OutputDirectory "mural-production-$timestamp.sql"
$manifest = Join-Path $OutputDirectory "mural-production-$timestamp.txt"

Push-Location $repositoryRoot
try {
  $timeTravel = (& npx wrangler d1 time-travel info mural-production 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw "Não foi possível obter o bookmark do D1." }

  & npx wrangler d1 export mural-production --remote --output $databaseBackup
  if ($LASTEXITCODE -ne 0) { throw "A exportação do D1 falhou." }

  $bucketInfo = (& npx wrangler r2 bucket info mural-uploads 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw "Não foi possível conferir o R2." }

  @(
    "Backup criado em UTC: $timestamp"
    "Banco: mural-production"
    "Arquivo SQL: $databaseBackup"
    ""
    "Time Travel:"
    $timeTravel
    ""
    "Estado do R2 (as imagens são protegidas por bucket lock):"
    $bucketInfo
  ) | Set-Content -LiteralPath $manifest -Encoding UTF8

  Write-Output "Backup concluído: $databaseBackup"
  Write-Output "Manifesto: $manifest"
} finally {
  Pop-Location
}
