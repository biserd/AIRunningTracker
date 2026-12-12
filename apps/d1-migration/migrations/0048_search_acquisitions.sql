-- One acquisition per new account; no search/referrer URLs, invoice IDs or activity data.
CREATE TABLE IF NOT EXISTS seo_acquisitions (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  path TEXT NOT NULL, keyword TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('organic','tagged')),
  joined_at TEXT NOT NULL, paid_at TEXT, checked_at TEXT
);
CREATE INDEX IF NOT EXISTS seo_signups_by_date ON seo_acquisitions(joined_at,paid_at);
