param(
  [Parameter(Mandatory = $true)]
  [string]$Timestamp
)

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$confirmation = Read-Host "A restauração sobrescreve o D1 de produção. Digite RESTORE mural-production para continuar"
if ($confirmation -cne "RESTORE mural-production") {
  throw "Restauração cancelada."
}

Push-Location $repositoryRoot
try {
  & npx wrangler d1 time-travel info mural-production --timestamp $Timestamp
  if ($LASTEXITCODE -ne 0) { throw "O ponto de restauração não está disponível." }
  & npx wrangler d1 time-travel restore mural-production --timestamp $Timestamp
  if ($LASTEXITCODE -ne 0) { throw "A restauração falhou." }
} finally {
  Pop-Location
}
