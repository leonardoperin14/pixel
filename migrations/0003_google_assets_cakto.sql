-- Google identity is added in place so existing user ids, advertisements and
-- reservations remain valid. password_hash is retained only for compatibility
-- with historic rows; the application no longer reads or writes passwords.
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN name TEXT;
ALTER TABLE users ADD COLUMN avatar_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_idx ON users(google_sub) WHERE google_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, sha256)
);
CREATE INDEX IF NOT EXISTS assets_user_id_idx ON assets(user_id);

ALTER TABLE advertisements ADD COLUMN asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS advertisements_asset_id_idx ON advertisements(asset_id);

ALTER TABLE payments RENAME TO payments_legacy;
CREATE TABLE payments (
  id TEXT PRIMARY KEY NOT NULL,
  reservation_id TEXT NOT NULL UNIQUE REFERENCES reservations(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'CAKTO' CHECK (provider IN ('CAKTO', 'MERCADO_PAGO')),
  provider_offer_id TEXT UNIQUE,
  provider_order_id TEXT UNIQUE,
  checkout_url TEXT,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING', 'APPROVED', 'REJECTED', 'ABANDONED', 'CANCELLED',
    'EXPIRED', 'REFUND_PENDING', 'REFUNDED', 'CHARGEBACK', 'REVIEW_REQUIRED'
  )),
  idempotency_key TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  failure_code TEXT,
  failure_message TEXT,
  refund_requested_at TEXT,
  raw_reference TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO payments (
  id, reservation_id, user_id, provider, provider_offer_id, provider_order_id,
  amount_cents, currency, status, idempotency_key, expires_at,
  raw_reference, created_at, updated_at
)
SELECT
  id, reservation_id, user_id, provider, NULL, provider_payment_id,
  amount_cents, currency,
  CASE status
    WHEN 'PENDING' THEN 'PENDING'
    WHEN 'APPROVED' THEN 'APPROVED'
    WHEN 'REJECTED' THEN 'REJECTED'
    WHEN 'CANCELLED' THEN 'CANCELLED'
    WHEN 'EXPIRED' THEN 'EXPIRED'
    WHEN 'REFUNDED' THEN 'REFUNDED'
    ELSE 'REVIEW_REQUIRED'
  END,
  idempotency_key,
  datetime(created_at, '+30 minutes'),
  raw_reference, created_at, updated_at
FROM payments_legacy;
DROP TABLE payments_legacy;
CREATE INDEX IF NOT EXISTS payments_user_pending_idx ON payments(user_id, status);

CREATE TABLE IF NOT EXISTS operational_alerts (
  id TEXT PRIMARY KEY NOT NULL,
  payment_id TEXT REFERENCES payments(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
