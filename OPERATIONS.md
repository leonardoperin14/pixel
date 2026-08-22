# Operação de produção

## Backup do D1

O D1 `mural-production` usa Time Travel automaticamente. Antes de migrations, deploys de risco ou alterações comerciais, crie também uma exportação SQL:

```powershell
npm run backup:production
```

O comando grava o SQL e um manifesto com o bookmark atual em `backups/`, que não é versionado.

## Restauração do D1

Consulte primeiro a data UTC imediatamente anterior ao incidente. A restauração sobrescreve produção e exige confirmação digitada:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/restore-production.ps1 -Timestamp "2026-08-22T20:00:00Z"
```

Depois da restauração, valide `/api/mural`, login, dashboard e a correspondência entre `assets.object_key` e os objetos do R2. Registre o bookmark retornado pelo Wrangler; ele permite desfazer uma restauração equivocada.

## Proteção das imagens

O bucket `mural-uploads` usa redundância nativa do R2. A regra `protect-uploaded-assets` impede exclusão e sobrescrita por 30 dias, protegendo contra remoção acidental. Anúncios bloqueados deixam de ser servidos mesmo que o arquivo continue retido.

Verifique a regra com:

```powershell
npx wrangler r2 bucket lock list mural-uploads
```

## Incidentes de pagamento

Consulte registros não resolvidos em `operational_alerts` e pedidos `REVIEW_REQUIRED` ou `REFUND_PENDING`. Nunca publique manualmente apenas com base no corpo de um webhook: o servidor consulta o pedido na Cakto e exige produto, oferta, valor, status pago e método Pix.
