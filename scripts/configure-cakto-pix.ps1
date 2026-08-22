$ErrorActionPreference = "Stop"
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
  defaultPaymentMethod = "pix"
  showCouponField = $false
  showAddressFields = $false
  threeDsRetryEnabled = $false
  twoCardPayment = $false
  pixExpiresIn = 1800
}

$updated = Invoke-RestMethod -Method Put -Headers $headers -Uri $productUrl -ContentType "application/json" -Body ($payload | ConvertTo-Json -Depth 6)
if (@($updated.paymentMethods).Count -ne 1 -or $updated.paymentMethods[0] -ne "pix") {
  throw "A API da Cakto ignorou a alteração de meios de pagamento. Restrinja o produto manualmente a Pix no painel; o servidor continuará bloqueando publicação e solicitando reembolso para qualquer outro método."
}
Write-Output "Produto Cakto configurado para Pix-only, com expiração em 30 minutos."
