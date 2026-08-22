CREATE TABLE site_visitors (
  anonymous_session_id TEXT PRIMARY KEY NOT NULL,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  visit_count INTEGER NOT NULL DEFAULT 1 CHECK (visit_count > 0)
);

CREATE INDEX site_visitors_last_seen_idx ON site_visitors(last_seen_at);

CREATE TABLE impression_dedup (
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  anonymous_session_id TEXT NOT NULL,
  counted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (advertisement_id, anonymous_session_id)
);

CREATE INDEX impression_dedup_counted_at_idx ON impression_dedup(counted_at);
