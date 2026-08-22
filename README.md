# mural.

Plataforma de publicidade visual permanente em um mural de 1.000 × 1.000 pixels. A compra usa áreas quadradas, imagem com recorte central automático, login Google e checkout Pix hospedado pela Cakto.

## Fluxo

1. O visitante seleciona uma área livre e recebe o preço final.
2. Antes do upload, entra com Google. A área e a cotação são restauradas no retorno.
3. A imagem é validada e armazenada no R2. Arquivos idênticos do mesmo usuário reutilizam o asset por SHA-256.
4. O D1 cria uma intenção de compra e congela o preço por 30 minutos, sem bloquear nenhuma célula.
5. POST /api/checkout cria ou reutiliza a oferta Cakto e abre o checkout hospedado.
6. O webhook valida segredo, produto, oferta e valor. Só então tenta ocupar todas as células atomicamente e publica o anúncio.
7. Se outra compra já tiver vencido a disputa, o pagamento posterior recebe uma solicitação automática de reembolso.

O cliente nunca informa preço ao checkout. Pagamento, publicação, deduplicação de webhook e ocupação são decididos no servidor. Intenções pendentes não aparecem como ocupação e não impedem outras compras. A área mínima é 1×1 célula (10×10 px), a máxima é 20×20 células (200×200 px), há uma única compra em andamento por conta e contas novas podem iniciar até três compras por hora.

O preço usa pixels reais e cresce com a ocupação do mural: R$ 0,10, R$ 0,15, R$ 0,20, R$ 0,30, R$ 0,50 e R$ 1,00 por pixel nos checkpoints de 0%, 10%, 25%, 50%, 75% e 90%. Nesta fase não há desconto por tamanho; assim, um espaço mínimo de 10×10 px começa em R$ 10,00.

## Desenvolvimento

Requer Node.js 20.9+. Instale com npm install e execute npm run dev.

Verificações: npm run lint, npm test, npx tsc --noEmit, npm run build e npx opennextjs-cloudflare build.

## Google OpenID Connect

Crie um cliente Web no Google Cloud e cadastre exatamente a callback de produção https://1milhaodepixels.dev/api/auth/google/callback e, para desenvolvimento, http://localhost:3000/api/auth/google/callback.

Para desenvolvimento, copie `.env.example` para `.dev.vars` (ou `.env.local`) e preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL=http://localhost:3000` e `GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback`. O `next dev` inicializa o contexto local do OpenNext e lê as variáveis do Wrangler; `.env.local` também funciona como fallback para o OAuth.

Em produção, configure `APP_URL` e `GOOGLE_CALLBACK_URL` em `wrangler.jsonc` e grave o ID/segredo como secrets do Worker. O fluxo usa Authorization Code, PKCE, state, cookies HttpOnly temporários e escopos openid email profile. Apenas e-mails verificados são aceitos. No primeiro acesso, um usuário legado com o mesmo e-mail verificado recebe o `google_sub` sem mudar seu `user_id`.

## Cakto Pix

No painel Cakto:

1. Crie um produto cujo checkout aceite exclusivamente Pix, configure a validade do Pix em 30 minutos e copie o ID para CAKTO_PRODUCT_ID.
2. Crie uma chave de API com leitura/escrita de ofertas e pedidos e, se o painel separar esse escopo, leitura/escrita de webhooks. Configure CAKTO_CLIENT_ID e CAKTO_CLIENT_SECRET somente como secrets do Worker; nunca os grave no repositório ou envie por mensagem.
3. Cadastre https://SEU-DOMINIO/api/webhooks/cakto para pix_gerado, checkout_abandonment, purchase_approved, purchase_refused, refund e chargeback.
4. Copie o segredo gerado pelo webhook para CAKTO_WEBHOOK_SECRET.

Cada intenção de compra recebe uma oferta única com preço próprio e link hospedado. O servidor procura primeiro uma oferta anterior pelo identificador determinístico da intenção, recuperando com segurança falhas de rede sem criar outra oferta. Antes de publicar, ele consulta o pedido diretamente na Cakto e exige status pago, produto, oferta, valor e método Pix corretos. Se um pagamento confirmado por outro método escapar da configuração do painel, a compra não é publicada e entra na fila de reembolso automático. Consulte a [API de ofertas](https://docs.cakto.com.br/api-reference/offers/create) e o [guia de webhooks](https://docs.cakto.com.br/conceitos/webhooks).

## Cloudflare

Configure o D1 e R2 em wrangler.jsonc, aplique as migrations e grave os secrets Google, Cakto e CRON_SECRET com wrangler secret put.

O Worker executa a cada cinco minutos o endpoint protegido POST /api/cron/expire-reservations. Ele expira intenções e pagamentos pendentes e tenta novamente reembolsos que falharam temporariamente. Mantenha `APP_URL` correto e configure `CRON_SECRET`; o endpoint também pode ser acionado manualmente com `Authorization: Bearer <CRON_SECRET>`.

Antes de mudanças em produção, execute `npm run backup:production`. O procedimento de backup, restauração por Time Travel e proteção dos arquivos do R2 está em `OPERATIONS.md`.
