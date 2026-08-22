PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS pricing_tiers (
  id TEXT PRIMARY KEY NOT NULL,
  min_occupancy REAL NOT NULL CHECK (min_occupancy >= 0 AND min_occupancy <= 1),
  max_occupancy REAL NOT NULL CHECK (max_occupancy > min_occupancy AND max_occupancy <= 1.0001),
  price_per_pixel_cents INTEGER NOT NULL CHECK (price_per_pixel_cents > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  priority INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS size_discount_tiers (
  id TEXT PRIMARY KEY NOT NULL,
  min_pixels INTEGER NOT NULL CHECK (min_pixels >= 0),
  max_pixels INTEGER CHECK (max_pixels IS NULL OR max_pixels > min_pixels),
  discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (discount_bps >= 0 AND discount_bps <= 10000),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS advertisements (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  x INTEGER NOT NULL CHECK (x >= 0 AND x < 100),
  y INTEGER NOT NULL CHECK (y >= 0 AND y < 100),
  width_cells INTEGER NOT NULL CHECK (width_cells >= 2 AND width_cells <= 100),
  height_cells INTEGER NOT NULL CHECK (height_cells >= 2 AND height_cells <= 100),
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
  CHECK (x + width_cells <= 100),
  CHECK (y + height_cells <= 100)
);

CREATE INDEX IF NOT EXISTS advertisements_status_idx ON advertisements(status);
CREATE INDEX IF NOT EXISTS advertisements_user_id_idx ON advertisements(user_id);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  x INTEGER NOT NULL CHECK (x >= 0 AND x < 100),
  y INTEGER NOT NULL CHECK (y >= 0 AND y < 100),
  width_cells INTEGER NOT NULL CHECK (width_cells >= 2 AND width_cells <= 100),
  height_cells INTEGER NOT NULL CHECK (height_cells >= 2 AND height_cells <= 100),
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

CREATE INDEX IF NOT EXISTS reservations_user_status_idx ON reservations(user_id, status);
CREATE INDEX IF NOT EXISTS reservations_expiry_idx ON reservations(status, expires_at);

-- Auxiliary lock rows make D1's UNIQUE constraint the final race-condition guard.
-- Ads remain rectangles; this table never replaces the canonical ad geometry.
CREATE TABLE IF NOT EXISTS reservation_cells (
  cell_x INTEGER NOT NULL CHECK (cell_x >= 0 AND cell_x < 100),
  cell_y INTEGER NOT NULL CHECK (cell_y >= 0 AND cell_y < 100),
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  PRIMARY KEY (cell_x, cell_y)
);

CREATE INDEX IF NOT EXISTS reservation_cells_reservation_idx ON reservation_cells(reservation_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY NOT NULL,
  reservation_id TEXT NOT NULL UNIQUE REFERENCES reservations(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'MERCADO_PAGO',
  provider_payment_id TEXT UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'REFUNDED')),
  idempotency_key TEXT NOT NULL UNIQUE,
  raw_reference TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS payments_user_pending_idx ON payments(user_id, status);

CREATE TABLE IF NOT EXISTS click_events (
  id TEXT PRIMARY KEY NOT NULL,
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  anonymous_session_id TEXT,
  referrer TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS click_events_ad_created_idx ON click_events(advertisement_id, created_at);

CREATE TABLE IF NOT EXISTS impression_events (
  id TEXT PRIMARY KEY NOT NULL,
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  anonymous_session_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS impression_events_ad_created_idx ON impression_events(advertisement_id, created_at);

CREATE TABLE IF NOT EXISTS webhook_events (
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (provider, provider_event_id)
);

INSERT OR IGNORE INTO pricing_tiers (id, min_occupancy, max_occupancy, price_per_pixel_cents, priority) VALUES
  ('tier-0', 0, 0.10, 5, 0),
  ('tier-10', 0.10, 0.25, 7, 1),
  ('tier-25', 0.25, 0.50, 10, 2),
  ('tier-50', 0.50, 0.75, 15, 3),
  ('tier-75', 0.75, 0.90, 25, 4),
  ('tier-90', 0.90, 1.0001, 50, 5);

INSERT OR IGNORE INTO size_discount_tiers (id, min_pixels, max_pixels, discount_bps) VALUES
  ('size-small', 0, 800, 0),
  ('size-medium', 800, 2500, 500),
  ('size-large', 2500, 10000, 1000),
  ('size-xl', 10000, NULL, 1500);
