-- A visible, reversible fixture that represents a successful Cakto webhook.
-- It is attached to Leonardo's account when present, and to a technical user
-- in fresh/local databases. The first free 10x10-cell area is selected.
INSERT OR IGNORE INTO users (
  id, email, password_hash, email_verified_at, name
) VALUES (
  'ui-test-user', 'teste-ui@1milhaodepixels.dev', 'oauth-only', datetime('now'), 'Teste de UI'
);

WITH RECURSIVE
  numbers(value) AS (SELECT 0 UNION ALL SELECT value + 1 FROM numbers WHERE value < 90),
  candidate(x, y) AS (
    SELECT x.value, y.value
    FROM numbers x CROSS JOIN numbers y
    WHERE NOT EXISTS (
      SELECT 1 FROM mural_cells c
      WHERE c.cell_x BETWEEN x.value AND x.value + 9
        AND c.cell_y BETWEEN y.value AND y.value + 9
    )
    ORDER BY y.value, x.value
    LIMIT 1
  )
INSERT OR IGNORE INTO advertisements (
  id, user_id, slug, x, y, width_cells, height_cells, title, description,
  destination_url, display_mode, status, quoted_price_cents, payment_id,
  click_count, impression_count, paid_at, published_at
)
SELECT
  'ui-test-ad',
  COALESCE((SELECT id FROM users WHERE email = 'leonardomperin14@gmail.com'), 'ui-test-user'),
  'compra-confirmada-teste', x, y, 10, 10, 'Link de teste',
  'Anúncio criado para validar a UI, o redirecionamento e os contadores após um webhook aprovado.',
  'https://example.com/?utm_source=1milhaodepixels&utm_medium=teste-webhook',
  'NORMAL', 'PUBLISHED', 100000, 'ui-test-payment', 0, 0, datetime('now'), datetime('now')
FROM candidate;

INSERT OR IGNORE INTO reservations (
  id, user_id, x, y, width_cells, height_cells, quoted_price_cents,
  price_per_pixel_cents, pricing_tier_id, advertisement_id, status,
  expires_at, converted_at
)
SELECT
  'ui-test-reservation', user_id, x, y, width_cells, height_cells,
  100000, 10, 'tier-0', id, 'CONVERTED', datetime('now', '+30 minutes'), datetime('now')
FROM advertisements WHERE id = 'ui-test-ad';

INSERT OR IGNORE INTO payments (
  id, reservation_id, user_id, provider, provider_offer_id, provider_order_id,
  amount_cents, currency, status, idempotency_key, expires_at, raw_reference
)
SELECT
  'ui-test-payment', 'ui-test-reservation', user_id, 'CAKTO',
  'ui-test-offer', 'ui-test-order', 100000, 'BRL', 'APPROVED',
  'ui-test-idempotency', datetime('now', '+30 minutes'),
  '{"event":"purchase_approved","orderId":"ui-test-order","fixture":true}'
FROM reservations WHERE id = 'ui-test-reservation';

INSERT OR IGNORE INTO webhook_events (provider, provider_event_id)
SELECT 'CAKTO', 'purchase_approved:ui-test-order'
WHERE EXISTS (SELECT 1 FROM payments WHERE id = 'ui-test-payment');

WITH RECURSIVE
  offsets(value) AS (SELECT 0 UNION ALL SELECT value + 1 FROM offsets WHERE value < 9)
INSERT OR IGNORE INTO mural_cells (cell_x, cell_y, advertisement_id)
SELECT a.x + x.value, a.y + y.value, a.id
FROM advertisements a CROSS JOIN offsets x CROSS JOIN offsets y
WHERE a.id = 'ui-test-ad';
