-- Remove only the successful-purchase fixture introduced by migrations 0008
-- and 0009. Real advertisements, including cancelled drafts, are preserved.
DELETE FROM impression_dedup
WHERE advertisement_id = '11111111-1111-4111-8111-111111111111';

DELETE FROM impression_events
WHERE advertisement_id = '11111111-1111-4111-8111-111111111111';

DELETE FROM click_events
WHERE advertisement_id = '11111111-1111-4111-8111-111111111111';

DELETE FROM mural_cells
WHERE advertisement_id = '11111111-1111-4111-8111-111111111111';

DELETE FROM operational_alerts
WHERE payment_id = '33333333-3333-4333-8333-333333333333';

DELETE FROM webhook_events
WHERE provider = 'CAKTO'
  AND provider_event_id = 'purchase_approved:ui-test-order';

UPDATE advertisements
SET payment_id = NULL
WHERE id = '11111111-1111-4111-8111-111111111111';

DELETE FROM payments
WHERE id = '33333333-3333-4333-8333-333333333333';

DELETE FROM reservations
WHERE id = '22222222-2222-4222-8222-222222222222';

DELETE FROM advertisements
WHERE id = '11111111-1111-4111-8111-111111111111';

DELETE FROM users
WHERE id = 'ui-test-user'
  AND NOT EXISTS (SELECT 1 FROM sessions WHERE user_id = 'ui-test-user')
  AND NOT EXISTS (SELECT 1 FROM assets WHERE user_id = 'ui-test-user')
  AND NOT EXISTS (SELECT 1 FROM advertisements WHERE user_id = 'ui-test-user')
  AND NOT EXISTS (SELECT 1 FROM reservations WHERE user_id = 'ui-test-user')
  AND NOT EXISTS (SELECT 1 FROM payments WHERE user_id = 'ui-test-user');
