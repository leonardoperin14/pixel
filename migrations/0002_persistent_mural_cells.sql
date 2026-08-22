-- Shared per-cell occupancy is the database-level race-condition guard.
-- Rectangles remain the canonical business representation; this table is only
-- an atomic index that makes two concurrent reservations mutually exclusive.
CREATE TABLE IF NOT EXISTS mural_cells (
  cell_x INTEGER NOT NULL CHECK (cell_x >= 0 AND cell_x < 100),
  cell_y INTEGER NOT NULL CHECK (cell_y >= 0 AND cell_y < 100),
  reservation_id TEXT REFERENCES reservations(id) ON DELETE CASCADE,
  advertisement_id TEXT REFERENCES advertisements(id) ON DELETE CASCADE,
  PRIMARY KEY (cell_x, cell_y),
  CHECK ((reservation_id IS NOT NULL) <> (advertisement_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS mural_cells_reservation_idx ON mural_cells(reservation_id);
CREATE INDEX IF NOT EXISTS mural_cells_advertisement_idx ON mural_cells(advertisement_id);

ALTER TABLE advertisements ADD COLUMN image_width INTEGER;
ALTER TABLE advertisements ADD COLUMN image_height INTEGER;
ALTER TABLE advertisements ADD COLUMN image_scale INTEGER NOT NULL DEFAULT 100;
ALTER TABLE advertisements ADD COLUMN image_offset_x INTEGER NOT NULL DEFAULT 0;
ALTER TABLE advertisements ADD COLUMN image_offset_y INTEGER NOT NULL DEFAULT 0;

