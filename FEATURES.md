# Mural — estado funcional

## Entregue

- Mural SVG de 1.000 × 1.000 px com seleção quadrada e cantos de 90°.
- HUD de ocupação, visitantes, pixels livres, arrecadação e checkpoints de 10%, 25%, 50%, 75% e 90%.
- Cotação server-side por pixel real, de R$ 0,10 a R$ 1,00 conforme a ocupação, sem desconto oculto por tamanho.
- Preview imediato com cover central, sem escala ou deslocamento manual.
- Login exclusivo por Google OpenID Connect com PKCE, state, e-mail verificado e retorno interno sanitizado.
- Vínculo de conta antiga por e-mail verificado sem trocar o user_id.
- Upload R2 validado e assets reutilizáveis por user_id + SHA-256.
- Intenção de compra sem bloqueio de células, preço congelado e expiração em 30 minutos.
- Checkout Pix hospedado da Cakto, oferta por intenção de compra e resposta idempotente.
- Webhook Cakto com comparação constante do segredo, deduplicação por evento:data.id e confirmação canônica de produto, oferta, valor, status pago e Pix.
- Ocupação e publicação atômicas após pagamento válido; em disputa simultânea, uma compra vence e a outra solicita reembolso automático.
- Retentativa periódica de reembolsos que falharam temporariamente.
- Histórico para abandono, recusa, expiração, reembolso, chargeback e revisão operacional.
- Dashboard autenticado com logout, visualizações, cliques e CTR por anúncio.
- Contagem deduplicada de visitantes do mural e visualizações por anúncio.
- Página de acompanhamento do Pix com atualização automática até publicação ou falha.
- Backup exportável do D1, restauração protegida por confirmação e retenção contra exclusão acidental no R2.

## Contratos

- POST /api/upload retorna assetId, sha256, reused e os metadados da imagem.
- POST /api/reservations é o endpoint legado de intenção de compra: recebe geometria, assetId, texto e URL, mas não ocupa células.
- POST /api/checkout recebe somente reservationId e retorna checkoutUrl, expiresAt e paymentStatus.
- POST /api/webhooks/cakto é público, mas exige o segredo Cakto no corpo.

## Operação ainda recomendada

- Rate limiting/Turnstile em login, upload e início de compra.
- Moderação administrativa e resolução dos registros operational_alerts.
- Teste E2E contra credenciais sandbox/reais da Google e Cakto.
- Monitoramento do cron de expiração e dos alertas operacionais.
