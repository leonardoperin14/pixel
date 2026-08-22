-- Rebuild the purchase tables so a commercial area can start at one 10x10
-- grid cell. All related data is copied before the legacy tables are dropped.
PRAGMA defer_foreign_keys = ON;

ALTER TABLE operational_alerts RENAME TO operational_alerts_min_20_legacy;
ALTER TABLE mural_cells RENAME TO mural_cells_min_20_legacy;
ALTER TABLE click_events RENAME TO click_events_min_20_legacy;
ALTER TABLE impression_events RENAME TO impression_events_min_20_legacy;
ALTER TABLE payments RENAME TO payments_min_20_legacy;
ALTER TABLE reservations RENAME TO reservations_min_20_legacy;
ALTER TABLE advertisements RENAME TO advertisements_min_20_legacy;

CREATE TABLE advertisements (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  x INTEGER NOT NULL CHECK (x >= 0 AND x < 100),
  y INTEGER NOT NULL CHECK (y >= 0 AND y < 100),
  width_cells INTEGER NOT NULL CHECK (width_cells >= 1 AND width_cells <= 100),
  height_cells INTEGER NOT NULL CHECK (height_cells >= 1 AND height_cells <= 100),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  destination_url TEXT NOT NULL,
  image_key TEXT,
  image_type TEXT,
  display_mode TEXT NOT NULL DEFAULT 'NORMAL' CHECK (display_mode IN ('NORMAL', 'PIXEL_ART')),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'RESERVED', 'PAID', 'PUBLISHED', 'BLOCKED', 'CANCELLED')),
  quoted_price_cents INTEGER,
  payment_id TEXT,
  click_count INTEGER NOT NULL DEFAULT 0,
  impression_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT,
  published_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  image_width INTEGER,
  image_height INTEGER,
  image_scale INTEGER NOT NULL DEFAULT 100,
  image_offset_x INTEGER NOT NULL DEFAULT 0,
  image_offset_y INTEGER NOT NULL DEFAULT 0,
  asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  CHECK (x + width_cells <= 100),
  CHECK (y + height_cells <= 100)
);

CREATE TABLE reservations (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  x INTEGER NOT NULL CHECK (x >= 0 AND x < 100),
  y INTEGER NOT NULL CHECK (y >= 0 AND y < 100),
  width_cells INTEGER NOT NULL CHECK (width_cells >= 1 AND width_cells <= 100),
  height_cells INTEGER NOT NULL CHECK (height_cells >= 1 AND height_cells <= 100),
  quoted_price_cents INTEGER NOT NULL CHECK (quoted_price_cents > 0),
  price_per_pixel_cents INTEGER NOT NULL CHECK (price_per_pixel_cents > 0),
  pricing_tier_id TEXT REFERENCES pricing_tiers(id),
  advertisement_id TEXT REFERENCES advertisements(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CONVERTED', 'CANCELLED')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  converted_at TEXT,
  CHECK (x + width_cells <= 100),
  CHECK (y + height_cells <= 100)
);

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

CREATE TABLE mural_cells (
  cell_x INTEGER NOT NULL CHECK (cell_x >= 0 AND cell_x < 100),
  cell_y INTEGER NOT NULL CHECK (cell_y >= 0 AND cell_y < 100),
  reservation_id TEXT REFERENCES reservations(id) ON DELETE CASCADE,
  advertisement_id TEXT REFERENCES advertisements(id) ON DELETE CASCADE,
  PRIMARY KEY (cell_x, cell_y),
  CHECK ((reservation_id IS NOT NULL) <> (advertisement_id IS NOT NULL))
);

CREATE TABLE click_events (
  id TEXT PRIMARY KEY NOT NULL,
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  anonymous_session_id TEXT,
  referrer TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE impression_events (
  id TEXT PRIMARY KEY NOT NULL,
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  anonymous_session_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE operational_alerts (
  id TEXT PRIMARY KEY NOT NULL,
  payment_id TEXT REFERENCES payments(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO advertisements SELECT * FROM advertisements_min_20_legacy;
INSERT INTO reservations SELECT * FROM reservations_min_20_legacy;
INSERT INTO payments SELECT * FROM payments_min_20_legacy;
INSERT INTO mural_cells SELECT * FROM mural_cells_min_20_legacy;
INSERT INTO click_events SELECT * FROM click_events_min_20_legacy;
INSERT INTO impression_events SELECT * FROM impression_events_min_20_legacy;
INSERT INTO operational_alerts SELECT * FROM operational_alerts_min_20_legacy;

DROP TABLE operational_alerts_min_20_legacy;
DROP TABLE mural_cells_min_20_legacy;
DROP TABLE click_events_min_20_legacy;
DROP TABLE impression_events_min_20_legacy;
DROP TABLE payments_min_20_legacy;
DROP TABLE reservations_min_20_legacy;
DROP TABLE advertisements_min_20_legacy;

CREATE INDEX advertisements_status_idx ON advertisements(status);
CREATE INDEX advertisements_user_id_idx ON advertisements(user_id);
CREATE INDEX advertisements_asset_id_idx ON advertisements(asset_id);
CREATE INDEX reservations_user_status_idx ON reservations(user_id, status);
CREATE INDEX reservations_expiry_idx ON reservations(status, expires_at);
CREATE INDEX payments_user_pending_idx ON payments(user_id, status);
CREATE INDEX mural_cells_reservation_idx ON mural_cells(reservation_id);
CREATE INDEX mural_cells_advertisement_idx ON mural_cells(advertisement_id);
CREATE INDEX click_events_ad_created_idx ON click_events(advertisement_id, created_at);
CREATE INDEX impression_events_ad_created_idx ON impression_events(advertisement_id, created_at);

UPDATE pricing_tiers
SET price_per_pixel_cents = CASE id
  WHEN 'tier-0' THEN 20
  WHEN 'tier-10' THEN 30
  WHEN 'tier-25' THEN 40
  WHEN 'tier-50' THEN 60
  WHEN 'tier-75' THEN 80
  WHEN 'tier-90' THEN 100
  ELSE price_per_pixel_cents
END;

UPDATE size_discount_tiers SET discount_bps = 0;

PRAGMA defer_foreign_keys = OFF;
