Você é o principal engenheiro de software deste projeto.

Quero que você implemente uma plataforma web de publicidade visual inspirada conceitualmente na Million Dollar Homepage, mas com identidade, UX e regras próprias.

O produto é um grande mural visual onde empresas, SaaS, ferramentas, projetos e pessoas compram áreas do mural para colocar sua logo/imagem, nome, descrição e link. O anúncio permanece publicado permanentemente após o pagamento.

IMPORTANTE:
- Antes de modificar qualquer arquivo, inspecione detalhadamente o repositório existente.
- Identifique framework, arquitetura, banco, autenticação, componentes, convenções, variáveis de ambiente e integrações já existentes.
- Não recrie o projeto desnecessariamente.
- Preserve o que já funciona.
- Caso exista implementação parcial, evolua-a em vez de duplicá-la.
- Não faça apenas um mockup. Implemente a lógica real do produto.
- Priorize segurança, consistência transacional e boa UX.
- Gere código de produção, organizado, tipado e testável.
- Não coloque secrets no frontend.
- Não implemente soluções frágeis apenas para “fazer funcionar”.

==================================================
1. VISÃO DO PRODUTO
==================================================

Criar um grande mural visual de anúncios.

O conceito central:

- O mural possui 1.000 × 1.000 pixels lógicos.
- Total: 1.000.000 pixels.
- Internamente o mural é dividido em células de 10 × 10 pixels.
- Portanto existem 100 × 100 células.
- Cada célula representa 10 × 10 pixels lógicos.
- O usuário NÃO deve precisar desenhar pixel por pixel.
- A experiência deve ser de comprar uma área publicitária.
- O usuário seleciona uma área, envia uma logo/imagem, informa URL, nome e descrição e publica após pagamento.
- Depois de pago, o anúncio é permanente, salvo regras administrativas.
- Uma área já vendida nunca pode ser sobrescrita por outro usuário.
- Não permitir compra de áreas sobrepostas.

O mural precisa parecer visualmente rico, interessante e compartilhável.

O sistema deve funcionar muito bem tanto no desktop quanto no mobile.

==================================================
2. STACK / ARQUITETURA
==================================================

Preferência tecnológica:

Frontend / aplicação:
- Next.js
- TypeScript
- App Router
- React
- Tailwind CSS, se já estiver presente no projeto

Backend:
- Next.js Route Handlers / Server Actions, conforme arquitetura existente
- Todas as operações sensíveis devem acontecer no servidor

Banco:
- Supabase PostgreSQL

Autenticação:
- Supabase Auth

Storage:
- Supabase Storage ou solução já existente no projeto

Infra:
- Compatível com Vercel e Cloudflare
- Não acoplar desnecessariamente a aplicação a recursos impossíveis de rodar fora da Cloudflare

Pagamento:
- Mercado Pago
- PIX
- Webhook real
- Idempotência obrigatória

Proteção:
- Rate limiting
- Cloudflare Turnstile quando apropriado
- validações server-side
- proteção contra abuso

==================================================
3. TAMANHO E REPRESENTAÇÃO DO MURAL
==================================================

O mural lógico é:

WIDTH = 1000
HEIGHT = 1000

TOTAL PIXELS = 1.000.000

Grid:

CELL_SIZE = 10

GRID_WIDTH = 100
GRID_HEIGHT = 100

TOTAL CELLS = 10.000

Não armazenar 1 registro por pixel.

Nunca criar 1.000.000 registros para representar os pixels.

Representar cada anúncio como retângulo alinhado à grid de 10 × 10.

Exemplo:

x = 30
y = 20
width = 4 cells
height = 3 cells

Visualmente:

40 × 30 pixels lógicos.

A posição e tamanho devem ser armazenados de forma normalizada.

==================================================
4. UNIDADE COMERCIAL
==================================================

O usuário compra células agrupadas em um retângulo.

Não permitir, no MVP, anúncios arbitrários que não estejam alinhados à grid.

Toda área comprada deve respeitar:

x, y, width, height

alinhados às células.

Exemplos:

20×20
30×20
50×30
50×50
100×100

etc.

Não exigir desenho manual.

O usuário deve poder selecionar visualmente um retângulo arrastando sobre o mural.

==================================================
5. TAMANHO MÍNIMO
==================================================

Definir um tamanho mínimo comercial razoável.

Sugestão inicial:

MIN_WIDTH = 2 cells
MIN_HEIGHT = 2 cells

Ou seja:

20 × 20 pixels lógicos.

Esse valor deve ficar configurável.

Também deve ser possível futuramente alterar o tamanho mínimo sem alterar toda a arquitetura.

==================================================
6. PREÇO DINÂMICO
==================================================

O preço deve aumentar conforme a ocupação do mural cresce.

Não usar preço completamente fixo.

Criar uma estrutura configurável de pricing tiers.

Exemplo inicial:

0%–10% ocupado:
R$ 0,05 por pixel lógico

10%–25%:
R$ 0,07

25%–50%:
R$ 0,10

50%–75%:
R$ 0,15

75%–90%:
R$ 0,25

90%–100%:
R$ 0,50

IMPORTANTE:
- Esses valores devem ficar configuráveis no banco/config.
- Não espalhar valores hardcoded por vários arquivos.
- O preço deve ser calculado no backend.
- Nunca confiar no preço enviado pelo frontend.
- O frontend apenas solicita uma cotação.
- O backend calcula o preço real.

Criar função:

calculateAdvertisementPrice(area, currentOccupancy, pricingRules)

O sistema deve retornar:

- areaPixels
- areaCells
- currentPricePerPixel
- basePrice
- sizeDiscount, se implementado
- finalPrice
- currentOccupancy
- nextTier
- amountUntilNextTier

==================================================
7. DESCONTO POR ÁREA
==================================================

Criar suporte a desconto progressivo para áreas maiores.

Objetivo:
- incentivar anúncios maiores
- reduzir fragmentação
- deixar o mural mais bonito

Exemplo conceitual:

Área pequena:
preço cheio

Área média:
pequeno desconto por pixel

Área grande:
desconto maior por pixel

Não deixar a fórmula arbitrária.

Criar uma função centralizada e configurável.

O frontend deve mostrar claramente:

"Você está comprando 2.500 pixels"

"Preço base: R$ X"

"Desconto por área: R$ Y"

"Total: R$ Z"

==================================================
8. PREÇO DEVE SER CALCULADO COM BASE NO MOMENTO DA RESERVA
==================================================

Quando o usuário inicia uma compra:

1. validar área
2. verificar disponibilidade
3. calcular preço no servidor
4. criar reserva
5. guardar o preço congelado daquela reserva
6. gerar cobrança PIX

Não recalcular aleatoriamente o preço daquela mesma reserva.

A reserva deve manter:

quoted_price
price_per_pixel
pricing_tier
expires_at

Se a reserva expirar, a área volta a ficar disponível.

==================================================
9. RESERVA TEMPORÁRIA
==================================================

Quando o usuário seleciona uma área e inicia pagamento:

STATUS:

AVAILABLE
→ RESERVED
→ PAID

A reserva deve expirar após determinado tempo.

Sugestão inicial:

15 minutos.

Campo:

expires_at

Quando expirar:

RESERVED → AVAILABLE

A área reservada não pode ser comprada por outro usuário.

Implementar controle para impedir duas reservas simultâneas na mesma área.

==================================================
10. PREVENÇÃO DE OVERLAP / RACE CONDITION
==================================================

Essa parte é CRÍTICA.

Duas pessoas nunca podem comprar a mesma área.

Exemplo:

Usuário A seleciona:
x=10 y=20 width=5 height=5

Usuário B seleciona exatamente a mesma área ao mesmo tempo.

Somente um pode obter a reserva.

A solução deve ser transacional e segura no PostgreSQL.

Não confiar somente no frontend.

Criar mecanismo robusto de lock/transação/checagem de overlap.

A lógica de reserva deve ser atômica.

Se necessário, usar funções PostgreSQL / RPC para garantir consistência.

==================================================
11. BANCO DE DADOS
==================================================

Criar schema adequado.

Sugestão mínima:

profiles
advertisements
advertisement_reservations
payments
pricing_tiers
click_events
impression_events
admin_users

Tabela advertisements:

id
user_id
x
y
width_cells
height_cells
title
description
destination_url
image_url
image_type
display_mode
status
created_at
paid_at
published_at
payment_id
click_count
impression_count

Status:

DRAFT
RESERVED
PAID
PUBLISHED
BLOCKED
CANCELLED

Tabela reservations:

id
user_id
x
y
width_cells
height_cells
quoted_price
price_per_pixel
pricing_tier_id
status
expires_at
created_at

Status:

ACTIVE
EXPIRED
CONVERTED
CANCELLED

Tabela payments:

id
reservation_id
user_id
provider
provider_payment_id
amount
currency
status
idempotency_key
raw_reference
created_at
updated_at

Status:

PENDING
APPROVED
REJECTED
CANCELLED
EXPIRED
REFUNDED

Tabela pricing_tiers:

id
min_occupancy
max_occupancy
price_per_pixel
active
priority

Tabela click_events:

id
advertisement_id
created_at
referrer
user_agent
anonymous_session_id

Tabela impression_events:

id
advertisement_id
created_at
anonymous_session_id

Evitar guardar dados pessoais desnecessários.

==================================================
12. AUTH
==================================================

Usuário deve poder criar conta/login.

Para comprar:

- login obrigatório

Não depender apenas de email para segurança.

Usar user_id interno.

Permitir autenticação por email/password e estruturar para social auth futuramente.

Após login, usuário possui dashboard.

==================================================
13. DASHBOARD DO ANUNCIANTE
==================================================

Criar:

/dashboard

Mostrar:

- anúncios do usuário
- status
- área
- tamanho
- preço
- data de publicação
- visualizações
- cliques
- CTR
- URL de destino
- preview do anúncio

Para anúncio reservado:

mostrar contador de expiração.

Para anúncio pago:
mostrar ativo.

Para anúncio expirado:
mostrar que precisa fazer nova reserva.

==================================================
14. PÁGINA PÚBLICA DO ANÚNCIO
==================================================

Criar rota:

/a/[slug]

ou equivalente.

Cada anúncio deve ter uma URL pública própria.

Mostrar:

- logo
- nome
- descrição
- preview
- posição no mural
- tamanho
- data de entrada
- número de visualizações
- número de cliques
- botão "Visitar site"

Exemplo:

/a/minha-saas

==================================================
15. CLIQUE PARA O SAAS
==================================================

O anúncio deve ser clicável.

Não mandar o usuário diretamente para a URL sem registrar analytics.

Usar uma rota intermediária:

/go/[advertisementId]

Fluxo:

1. validar anúncio
2. registrar evento de clique
3. redirecionar para destination_url

Não armazenar IP puro desnecessariamente.

Criar alguma estratégia para evitar contagem abusiva de cliques.

Exemplo:
- mesma sessão não gerar centenas de cliques em segundos
- rate limit
- deduplicação temporal

==================================================
16. ANALYTICS
==================================================

Mostrar para anunciante:

- impressions
- clicks
- CTR

CTR:

clicks / impressions

Criar contadores eficientes.

Não fazer SELECT COUNT(*) gigante em toda renderização do dashboard.

Preparar estrutura para agregação.

==================================================
17. MURAL VISUAL
==================================================

Criar uma página principal:

/

Ela deve mostrar o mural.

O mural precisa:

- ser responsivo
- permitir zoom
- permitir pan/arrastar
- permitir clicar nos anúncios
- exibir anúncios corretamente
- carregar rápido
- não renderizar 1.000.000 DOM elements

NÃO criar 1 div por pixel.

Usar abordagem eficiente:

- Canvas
OU
- SVG otimizado
OU
- outra renderização eficiente

A solução deve ser escolhida com base em performance.

Preferência inicial:
Canvas / WebGL / camada otimizada para o mural visual.

A UI deve funcionar bem com milhares de anúncios.

==================================================
18. ZOOM E NAVEGAÇÃO
==================================================

Desktop:
- wheel zoom
- drag/pan
- click

Mobile:
- pinch zoom
- drag
- tap

Criar controles:

+
-

"Reset view"

"Encontrar meu anúncio"

==================================================
19. SELEÇÃO DE ÁREA
==================================================

Criar modo de seleção.

Usuário clica em:

"Comprar espaço"

Depois entra no mural.

Ele pode arrastar para selecionar células.

Mostrar live:

Área:
50 × 40

Pixels:
2.000

Células:
5 × 4

Preço:
R$ XX

O preço deve vir da API / lógica central.

Não permitir selecionar:

- área fora do mural
- área ocupada
- área menor que mínimo
- área irregular
- área sobreposta

Mostrar claramente as áreas disponíveis e ocupadas.

==================================================
20. EVITAR ESPAÇOS FEIOS
==================================================

O sistema deve incentivar áreas maiores.

Ao selecionar uma área pequena, mostrar sugestões:

"Quer aumentar seu anúncio?"

Exemplo:

20 × 20
R$ 20

Sugestão:

40 × 20
R$ 36

Sugestão:

40 × 40
R$ 68

A ideia é reduzir fragmentação.

==================================================
21. UPLOAD DE IMAGEM / LOGO
==================================================

O usuário não desenha a logo manualmente.

Permitir upload de:

PNG
JPG/JPEG
WebP
SVG

Recomendação visual:
SVG/PNG com transparência.

Limite inicial:
5 MB

Validar:

- MIME type
- extensão
- tamanho
- dimensões
- conteúdo

Nunca confiar somente na extensão.

==================================================
22. PROCESSAMENTO DA LOGO
==================================================

Depois do upload:

1. detectar dimensões
2. preservar proporção
3. mostrar preview
4. permitir mover
5. permitir redimensionar
6. permitir ajuste dentro da área

O usuário deve visualizar exatamente como o anúncio ficará.

Criar editor visual.

==================================================
23. MODOS DE EXIBIÇÃO
==================================================

Criar dois modos:

NORMAL
- imagem/logo com qualidade preservada

PIXEL_ART
- converter visualmente a logo para estilo pixel art

Para o pixel art:

- reduzir resolução
- usar nearest-neighbor
- não aplicar smoothing
- permitir paleta limitada no futuro

Salvar:

display_mode

Valores:

NORMAL
PIXEL_ART

==================================================
24. SVG
==================================================

SVG enviado pelo usuário deve ser sanitizado.

Não permitir:

- scripts
- javascript:
- eventos inline perigosos
- recursos externos perigosos
- conteúdo ativo

Não renderizar SVG arbitrário diretamente sem sanitização.

==================================================
25. PREVIEW
==================================================

Durante a criação:

Mostrar:

"Mural"

"Seu anúncio"

"Esta é aproximadamente a aparência final"

O preview deve representar a posição e dimensão reais.

Permitir:

- zoom
- mover logo
- reposicionar
- alterar modo
- trocar imagem

==================================================
26. DETECÇÃO DE ÁREA PEQUENA
==================================================

Se a área for pequena para a quantidade de texto/imagem:

mostrar aviso:

"Essa área pode ser pequena demais para sua logo/texto."

Não bloquear automaticamente.

Sugerir:

"Aumentar área"

==================================================
27. PAGAMENTO PIX
==================================================

Integrar Mercado Pago.

Nunca criar pagamento diretamente do frontend.

Fluxo:

Frontend
→ backend
→ validar usuário
→ validar reserva
→ validar área
→ calcular preço
→ criar idempotency key
→ Mercado Pago
→ salvar payment
→ retornar dados PIX

O frontend deve receber:

- QR Code
- copia e cola
- expiration
- amount
- payment status

Nunca expor ACCESS_TOKEN.

==================================================
28. IDEMPOTÊNCIA
==================================================

CRÍTICO.

Uma mesma operação não pode gerar múltiplos pagamentos por retries.

Cada reserva deve possuir uma operação de pagamento identificável.

Usar idempotency key estável para retries da mesma operação.

Não gerar uma nova key toda vez que a mesma requisição for repetida.

Persistir idempotency_key.

Criar proteção no banco contra duplicação.

==================================================
29. PREVENÇÃO DE ABUSO DE PIX
==================================================

Não permitir que alguém gere milhares de PIX.

Regras iniciais:

- no máximo 1 pagamento pendente por usuário
- limites por IP
- rate limit da API
- limite por sessão
- limite para contas recém criadas
- CAPTCHA/Turnstile quando necessário
- cooldown entre tentativas
- cancelar/expirar cobranças antigas
- não permitir múltiplas reservas abusivas

Exemplo:

Usuário possui PIX pendente.

Se tentar criar outro:

"Você já possui um pagamento pendente."

Mostrar botão:

"Continuar pagamento"

ou

"Cancelar pagamento atual"

Também criar proteção contra spam de criação de reservas.

==================================================
30. RATE LIMIT
==================================================

Criar camada de rate limiting.

Aplicar principalmente a:

POST /api/reservations
POST /api/payments
POST /api/upload
POST /api/auth-related-sensitive-action
POST /api/click
GET /go/[id]

Não precisa aplicar limites agressivos ao conteúdo público comum.

A implementação pode usar solução adequada à infraestrutura.

Manter possibilidade de integração com Cloudflare.

==================================================
31. WEBHOOK DO MERCADO PAGO
==================================================

Criar endpoint seguro de webhook.

Exemplo:

/api/webhooks/mercadopago

Validar assinatura conforme documentação oficial do Mercado Pago.

Não confiar apenas no body recebido.

Após webhook:

1. validar origem
2. identificar pagamento
3. consultar pagamento na API do Mercado Pago
4. confirmar status
5. confirmar valor
6. confirmar referência interna
7. atualizar payment
8. converter reservation → PAID
9. publicar advertisement

O webhook deve ser idempotente.

Receber duas vezes o mesmo webhook não pode gerar estado inconsistente.

==================================================
32. VALOR DO PAGAMENTO
==================================================

Nunca confiar:

- amount do frontend
- area price do frontend
- payment status do frontend

O servidor deve calcular/validar tudo.

Comparar:

payment.amount
vs
reservation.quoted_price

Se divergir:
não publicar anúncio automaticamente.

==================================================
33. EXPIRAÇÃO DE RESERVAS
==================================================

Implementar mecanismo para expirar reservas.

Não depender apenas de alguém abrir a página.

Pode usar:

- cron
- scheduled job
- função periódica
- limpeza na consulta + job periódico

Reservas expiradas devem voltar a AVAILABLE.

==================================================
34. SEGURANÇA DO BANCO
==================================================

Usar Supabase RLS corretamente.

Usuário:

- só pode ver/editar seus próprios drafts/reservas permitidas
- nunca pode alterar anúncios de outro usuário
- não pode mudar payment status
- não pode mudar quoted_price
- não pode mudar ownership
- não pode publicar arbitrariamente

Operações administrativas devem exigir papel admin.

Nunca colocar service_role key no frontend.

==================================================
35. ADMIN PANEL
==================================================

Criar área administrativa.

Exemplo:

/admin

Permitir:

- visualizar usuários
- visualizar anúncios
- bloquear anúncio
- despublicar anúncio
- visualizar pagamentos
- visualizar reservas
- visualizar denúncias
- editar pricing tiers
- ver métricas gerais

Métricas:

- ocupação %
- pixels ocupados
- células vendidas
- receita
- usuários
- anúncios
- pagamentos aprovados
- pagamentos pendentes
- cliques
- impressões

==================================================
36. MODERAÇÃO
==================================================

Criar capacidade de bloquear anúncios.

Status:

BLOCKED

Quando bloqueado:

- não aparece no mural
- não recebe cliques
- página pública informa que anúncio está indisponível

Criar estrutura para denúncia futuramente.

==================================================
37. URL VALIDATION
==================================================

Destination URL deve:

- usar HTTPS
- não permitir javascript:
- não permitir data:
- não permitir URLs malformadas
- validar corretamente no backend

Considerar proteção contra open redirect abuse.

==================================================
38. CSRF / SECURITY HEADERS
==================================================

Implementar práticas adequadas para Next.js:

- secure cookies
- SameSite
- CSRF protection quando necessário
- Content Security Policy compatível
- X-Content-Type-Options
- Referrer-Policy
- Frame protections apropriadas
- proteção contra XSS

Não quebrar o funcionamento do upload/SVG.

==================================================
39. STORAGE
==================================================

Imagens devem ser armazenadas em bucket apropriado.

Não usar o banco para armazenar binário.

Estrutura sugerida:

advertisements/{userId}/{advertisementId}/original.ext

Opcionalmente:

preview/
thumbnail/

O nome do arquivo não deve ser controlado diretamente pelo usuário sem sanitização.

==================================================
40. IMAGENS / THUMBNAILS
==================================================

Criar versão otimizada do anúncio para o mural.

Não carregar imagem original gigante para cada item.

Criar:

- thumbnail
- display image
- original, se necessário

O mural deve carregar uma versão eficiente.

==================================================
41. PERFORMANCE
==================================================

Esse produto pode ter muitos anúncios.

Não fazer N+1 queries.

Não buscar 10.000 anúncios individualmente.

Não renderizar 10.000 componentes pesados desnecessariamente.

Considerar:

- viewport culling
- caching
- agregação
- memoization
- image optimization
- canvas
- paginação quando necessário

O mural inicial deve carregar rapidamente.

==================================================
42. SEO
==================================================

Criar SEO para:

homepage
anúncios públicos
páginas importantes

Adicionar:

- title
- description
- Open Graph
- Twitter/X metadata
- canonical
- sitemap
- robots.txt

Cada anúncio público deve ter metadata própria quando possível.

==================================================
43. LANDING PAGE
==================================================

A página inicial deve explicar o conceito rapidamente.

Hero:

"Compre um pedaço da internet."

Subheadline:

"Coloque sua marca no mural. Seu espaço é permanente."

CTA:

"Comprar espaço"

Também mostrar:

- % ocupado
- pixels vendidos
- anúncios publicados
- preço atual
- próximo aumento de preço

==================================================
44. FOMO / PRICE PROGRESSION
==================================================

Mostrar:

"23,7% do mural ocupado"

"Preço atual: R$0,07/pixel"

"Próximo nível: R$0,10/pixel"

"Faltam X pixels para o próximo preço"

Isso deve ser real e calculado pelo backend.

Não inventar números.

==================================================
45. LEADERBOARD
==================================================

Criar espaço para leaderboard.

Exemplo:

"Maiores anúncios"

1. Empresa A
2. SaaS B
3. Produto C

Ordenar por área comprada.

Também estruturar:

"Mais clicados"

"Mais visualizados"

Só mostrar métricas públicas que sejam adequadas.

==================================================
46. COMPARTILHAMENTO
==================================================

Cada anúncio deve ser facilmente compartilhável.

Criar:

- URL pública
- botão compartilhar
- metadata Open Graph
- imagem de preview

Opcional:
gerar uma imagem social do anúncio.

==================================================
47. EXPERIÊNCIA MOBILE
==================================================

Mural:
- touch
- pinch zoom
- pan

Checkout:
- totalmente responsivo

Upload:
- câmera/galeria quando disponível

Não deixar a seleção do mural impossível no celular.

Criar eventualmente uma maneira alternativa de informar:

X/Y + largura/altura

==================================================
48. ACESSIBILIDADE
==================================================

Implementar:

- labels
- keyboard navigation
- foco visível
- aria-labels
- contraste adequado
- botões acessíveis

Não depender somente de cores para informar disponibilidade.

==================================================
49. ESTADOS DE ERRO
==================================================

Criar UX para:

- área já ocupada
- área acabou de ser ocupada
- reserva expirou
- pagamento recusado
- PIX expirado
- webhook atrasado
- upload inválido
- URL inválida
- sessão expirada
- erro de rede

Mensagens devem ser compreensíveis.

==================================================
50. CHECKOUT
==================================================

Fluxo desejado:

1. selecionar área
2. confirmar dimensão
3. upload logo
4. nome
5. descrição
6. URL
7. preview
8. preço
9. reservar
10. gerar PIX
11. mostrar QR code
12. aguardar confirmação
13. confirmar pagamento
14. publicar anúncio
15. mostrar anúncio no mural

Não publicar antes do pagamento aprovado.

==================================================
51. STATUS EM TEMPO REAL
==================================================

Enquanto o usuário estiver esperando o PIX:

mostrar:

"Estamos aguardando o pagamento."

Atualizar status automaticamente.

Pode usar:

- polling
ou
- Supabase Realtime

Escolher abordagem confiável e simples.

Quando aprovado:

"Pagamento confirmado!"

"Seu anúncio está no ar."

==================================================
52. FINALIZAÇÃO DO ANÚNCIO
==================================================

Após pagamento:

- status = PAID/PUBLISHED
- reserva convertida
- área se torna permanentemente ocupada
- anúncio aparece no mural
- gerar slug
- registrar published_at

A ocupação do mural deve contar apenas anúncios realmente pagos/publicados.

Reservas temporárias não contam como ocupação permanente.

==================================================
53. IMPORTANTE SOBRE PREÇO E OCUPAÇÃO
==================================================

O cálculo de preço deve considerar o estado persistido do mural.

Evitar inconsistência onde duas pessoas veem exatamente o mesmo preço e conseguem comprar, mas ultrapassam a lógica esperada do sistema.

A operação final precisa recalcular o preço e validar a reserva no servidor.

==================================================
54. CONFIGURAÇÕES
==================================================

Criar configuração central:

MURAL_WIDTH = 1000
MURAL_HEIGHT = 1000
CELL_SIZE = 10
MIN_WIDTH_CELLS = 2
MIN_HEIGHT_CELLS = 2
RESERVATION_MINUTES = 15

E pricing tiers configuráveis.

Evitar magic numbers espalhados.

==================================================
55. TESTES
==================================================

Criar testes unitários e/ou integração para as partes críticas.

Obrigatórios:

1. cálculo de preço
2. cálculo de ocupação
3. seleção de área
4. detecção de overlap
5. criação de reserva
6. duas reservas simultâneas
7. expiração da reserva
8. idempotência do pagamento
9. webhook duplicado
10. webhook inválido
11. valor divergente
12. usuário tentando modificar anúncio de outro
13. URL inválida
14. upload inválido
15. rate limit
16. publicação somente após pagamento

Testar especialmente race conditions.

==================================================
56. MIGRATIONS
==================================================

Criar migrations do Supabase/PostgreSQL.

Não apenas criar tabelas manualmente.

As migrations precisam ser versionadas.

Criar índices adequados.

Considerar índices para:

advertisements(status)
advertisements(user_id)
payments(provider_payment_id)
payments(status)
reservations(status)
reservations(expires_at)

E outros necessários.

==================================================
57. OBSERVABILIDADE
==================================================

Criar logs estruturados para:

- criação de reserva
- pagamento criado
- webhook recebido
- pagamento aprovado
- pagamento rejeitado
- anúncio publicado
- reserva expirada
- tentativa de overlap
- bloqueio por rate limit

Nunca logar secrets.

Não logar dados sensíveis desnecessariamente.

==================================================
58. PRIVACIDADE
==================================================

Coletar apenas o necessário.

Não armazenar IP indefinidamente sem justificativa.

Para analytics, preferir IDs de sessão e dados agregados.

Criar estrutura que permita posteriormente:

- política de privacidade
- exclusão de conta
- exclusão de dados
- LGPD

==================================================
59. SEEDS / DEMO
==================================================

Criar dados de demonstração somente se isso facilitar desenvolvimento.

Deixar claramente separados de produção.

Não inserir anúncios falsos em produção automaticamente.

==================================================
60. VARIÁVEIS DE AMBIENTE
==================================================

Criar/atualizar .env.example.

Exemplo:

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

MERCADOPAGO_ACCESS_TOKEN=
MERCADOPAGO_WEBHOOK_SECRET=

NEXT_PUBLIC_APP_URL=

TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=

Nunca colocar valores reais.

==================================================
61. DOCUMENTAÇÃO
==================================================

Criar README explicando:

- arquitetura
- setup local
- Supabase
- migrations
- storage
- auth
- Mercado Pago
- PIX
- webhook
- variáveis de ambiente
- desenvolvimento
- testes
- deploy
- configuração da Cloudflare
- configuração do cron
- segurança

Criar também uma seção:

"Como testar pagamento PIX em ambiente de desenvolvimento"

==================================================
62. DEPLOY
==================================================

A aplicação deve estar preparada para:

Cloudflare + Vercel

ou

Cloudflare + plataforma de hosting compatível com Next.js.

Não colocar lógica essencial dependente de ambiente local.

==================================================
63. EXPERIÊNCIA VISUAL
==================================================

A interface deve parecer produto real, não projeto universitário.

Design:

- moderno
- limpo
- visual
- sensação de “internet wall”
- foco no mural
- animações discretas
- microinterações
- preço e ocupação bem visíveis

Evitar excesso de cards.

O mural deve ser o protagonista.

==================================================
64. PÁGINA PRINCIPAL — ESTRUTURA
==================================================

Hero:

"Compre um pedaço da internet."

CTA.

Logo abaixo:

- ocupação
- preço atual
- próximo aumento
- pixels restantes

Depois:

mural

Depois:

como funciona

Depois:

anúncios em destaque

Depois:

FAQ

==================================================
65. REGRAS IMPORTANTES
==================================================

Regra 1:
Nenhum anúncio pode sobrescrever outro.

Regra 2:
Nenhum anúncio pode ser publicado sem pagamento aprovado.

Regra 3:
Nenhum preço deve ser confiado do frontend.

Regra 4:
Nenhum payment secret pode aparecer no frontend.

Regra 5:
Webhooks precisam ser idempotentes.

Regra 6:
Reservas precisam expirar.

Regra 7:
Uma mesma operação não pode gerar vários PIX.

Regra 8:
O mural não deve depender de 1 elemento DOM por pixel.

Regra 9:
Imagens devem ser validadas e otimizadas.

Regra 10:
SVG precisa ser sanitizado.

Regra 11:
Usuário não pode editar anúncio de outro usuário.

Regra 12:
Preço e ocupação devem ser calculados com dados reais.

==================================================
66. IMPORTANTE SOBRE O ESCOPO DO MVP
==================================================

Não adicionar funcionalidades desnecessárias como:

- chat
- sistema social completo
- comentários
- sistema de seguidores
- marketplace complexo
- criptomoedas
- NFTs
- assinaturas

O objetivo é construir uma primeira versão extremamente bem executada do mural publicitário.

==================================================
67. ORDEM DE IMPLEMENTAÇÃO
==================================================

Implemente nesta ordem:

FASE 1
- analisar projeto
- arquitetura
- banco
- migrations
- auth

FASE 2
- mural
- grid
- seleção
- overlap
- cálculo de ocupação

FASE 3
- pricing tiers
- reserva
- expiração
- race conditions

FASE 4
- upload
- storage
- image processing
- editor
- preview
- pixel art

FASE 5
- checkout
- Mercado Pago PIX
- idempotência
- webhook

FASE 6
- publicação
- página pública
- redirect
- analytics

FASE 7
- dashboard
- admin
- leaderboard

FASE 8
- segurança
- rate limiting
- Turnstile
- headers
- logs

FASE 9
- testes
- performance
- SEO
- responsive
- documentação

==================================================
68. CRITÉRIOS DE ACEITE
==================================================

Considere a implementação concluída somente quando:

[ ] usuário consegue criar conta
[ ] usuário consegue selecionar uma área
[ ] sistema impede overlap
[ ] sistema calcula preço no backend
[ ] sistema mostra preço em tempo real
[ ] sistema permite upload de logo
[ ] sistema mostra preview
[ ] sistema permite mover/redimensionar logo
[ ] sistema suporta PNG/JPG/WebP/SVG
[ ] SVG é sanitizado
[ ] sistema possui modo normal
[ ] sistema possui modo pixel art
[ ] sistema cria reserva
[ ] reserva expira
[ ] pagamento PIX é criado no backend
[ ] idempotência está implementada
[ ] apenas um PIX pendente por usuário
[ ] rate limiting está implementado
[ ] webhook é validado
[ ] webhook é idempotente
[ ] pagamento é validado no servidor
[ ] anúncio só publica após pagamento
[ ] anúncio fica permanentemente ocupado após pagamento
[ ] anúncio possui URL pública
[ ] clique é rastreado
[ ] impressões são rastreadas
[ ] CTR é calculado
[ ] usuário possui dashboard
[ ] admin possui controle básico
[ ] mural funciona em mobile
[ ] zoom/pan funciona
[ ] mural não renderiza milhões de elementos
[ ] SEO básico funciona
[ ] README está atualizado
[ ] migrations funcionam do zero
[ ] testes críticos passam

==================================================
69. COMO VOCÊ DEVE TRABALHAR
==================================================

Antes de implementar:

1. examine o repositório
2. descreva resumidamente a arquitetura atual
3. identifique o que já existe e pode ser reaproveitado
4. identifique riscos técnicos
5. então implemente

Durante a implementação:

- mantenha TypeScript strict
- evite any
- mantenha funções pequenas e testáveis
- não duplique lógica
- centralize regras de negócio
- use server-side validation
- trate erros corretamente
- escreva comentários somente onde realmsente ajudam
- não invente APIs do Mercado Pago
- consulte a documentação oficial caso alguma integração esteja desatualizada

IMPORTANTE:
Se encontrar uma decisão arquitetural melhor do que alguma sugestão acima, você pode adaptá-la, mas deve preservar os requisitos funcionais e de segurança.

==================================================
70. RESULTADO ESPERADO
==================================================

Quero uma aplicação realmente funcional onde a experiência principal seja:

ENTRAR NO SITE
→ visualizar mural
→ clicar em "Comprar espaço"
→ selecionar área
→ ver preço atual
→ enviar logo
→ editar logo
→ informar nome/descrição/URL
→ ver preview
→ criar reserva
→ pagar via PIX
→ pagamento confirmado
→ anúncio aparece no mural
→ anúncio recebe cliques
→ anunciante acompanha estatísticas

O produto deve parecer uma plataforma comercial pronta para receber usuários reais, e não apenas uma prova de conceito.