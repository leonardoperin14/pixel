-- Keep the fixture indistinguishable from application-created records for
-- validators that correctly require UUID identifiers (notably impressions).
PRAGMA defer_foreign_keys = ON;

UPDATE advertisements
SET id = '11111111-1111-4111-8111-111111111111'
WHERE id = 'ui-test-ad';

UPDATE reservations
SET id = '22222222-2222-4222-8222-222222222222',
    advertisement_id = '11111111-1111-4111-8111-111111111111'
WHERE id = 'ui-test-reservation';

UPDATE payments
SET id = '33333333-3333-4333-8333-333333333333',
    reservation_id = '22222222-2222-4222-8222-222222222222'
WHERE id = 'ui-test-payment';

UPDATE advertisements
SET payment_id = '33333333-3333-4333-8333-333333333333'
WHERE id = '11111111-1111-4111-8111-111111111111';

UPDATE mural_cells
SET advertisement_id = '11111111-1111-4111-8111-111111111111'
WHERE advertisement_id = 'ui-test-ad';

UPDATE click_events
SET advertisement_id = '11111111-1111-4111-8111-111111111111'
WHERE advertisement_id = 'ui-test-ad';

UPDATE impression_events
SET advertisement_id = '11111111-1111-4111-8111-111111111111'
WHERE advertisement_id = 'ui-test-ad';

UPDATE impression_dedup
SET advertisement_id = '11111111-1111-4111-8111-111111111111'
WHERE advertisement_id = 'ui-test-ad';

UPDATE operational_alerts
SET payment_id = '33333333-3333-4333-8333-333333333333'
WHERE payment_id = 'ui-test-payment';

PRAGMA defer_foreign_keys = OFF;
