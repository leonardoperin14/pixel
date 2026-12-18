param(
  [string]$AppUrl = "https://1milhaodepixels.dev"
)

$ErrorActionPreference = "Stop"
$AppUrl = $AppUrl.TrimEnd("/")
if (-not $AppUrl.StartsWith("https://")) { throw "AppUrl precisa usar HTTPS." }
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$configuration = @{}
Get-Content (Join-Path $repositoryRoot ".env.local") | ForEach-Object {
  if ($_ -match '^([^#=]+)=(.*)$') {
    $configuration[$matches[1].Trim()] = $matches[2].Trim().Trim('"')
  }
}

foreach ($name in @("CAKTO_CLIENT_ID", "CAKTO_CLIENT_SECRET", "CAKTO_PRODUCT_ID")) {
  if (-not $configuration[$name]) { throw "Variável local ausente: $name" }
}

$tokenResponse = Invoke-RestMethod -Method Post -Uri "https://api.cakto.com.br/public_api/token/" -ContentType "application/x-www-form-urlencoded" -Body @{
  client_id = $configuration["CAKTO_CLIENT_ID"]
  client_secret = $configuration["CAKTO_CLIENT_SECRET"]
}
$headers = @{ Authorization = "Bearer $($tokenResponse.access_token)" }
$productUrl = "https://api.cakto.com.br/public_api/products/$($configuration['CAKTO_PRODUCT_ID'])/"
$product = Invoke-RestMethod -Headers $headers -Uri $productUrl
$categoryId = if ($product.category -is [string]) { $product.category } else { $product.category.id }
$payload = @{
  name = $product.name
  description = $product.description
  contentDeliveries = @($product.contentDeliveries)
  paymentMethods = @("pix")
  status = $product.status
  type = $product.type
  category = $categoryId
  price = [string]$product.price
  salesPage = $AppUrl
  showCouponField = $false
  showAddressFields = $false
  threeDsRetryEnabled = $false
  twoCardPayment = $false
}

$updated = Invoke-RestMethod -Method Put -Headers $headers -Uri $productUrl -ContentType "application/json" -Body ($payload | ConvertTo-Json -Depth 6)
if ($updated.salesPage -ne $AppUrl) { throw "A API da Cakto não confirmou a página de vendas." }

$webhooks = Invoke-RestMethod -Headers $headers -Uri "https://api.cakto.com.br/public_api/webhook/?limit=100"
$webhook = @($webhooks.results) | Where-Object {
  (@($_.products) | Where-Object { $_.id -eq $configuration["CAKTO_PRODUCT_ID"] }).Count -gt 0 -and
  ($_.name -like "Mural*" -or $_.url -like "*api/webhooks/cakto")
} | Select-Object -First 1
if (-not $webhook) { throw "Webhook do produto não encontrado na Cakto." }
$webhookPayload = @{
  name = $webhook.name
  url = "$AppUrl/api/webhooks/cakto"
  products = @($webhook.products | ForEach-Object { $_.id })
  events = @($webhook.events | ForEach-Object { $_.custom_id })
  status = "active"
}
$updatedWebhook = Invoke-RestMethod -Method Put -Headers $headers -Uri "https://api.cakto.com.br/public_api/webhook/$($webhook.id)/" -ContentType "application/json" -Body ($webhookPayload | ConvertTo-Json -Depth 6)
if ($updatedWebhook.url -ne "$AppUrl/api/webhooks/cakto" -or $updatedWebhook.status -ne "active") {
  throw "A API da Cakto não confirmou o webhook de produção."
}

Write-Output "Página de vendas e webhook canônico da Cakto configurados."
Write-Warning "A API pública não persiste Pix-only nem a página de obrigado. Confirme manualmente no painel: Configurações > somente PIX; Upsell/Downsell > Pix aprovado = $AppUrl/dashboard."
