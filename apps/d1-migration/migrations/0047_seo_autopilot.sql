-- Editorial records only. The day is the local New York publication slot.
CREATE TABLE IF NOT EXISTS seo_jobs (
  job_key TEXT PRIMARY KEY, state TEXT NOT NULL, started_at TEXT NOT NULL,
  finished_at TEXT, detail TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS seo_guides (
  slug TEXT PRIMARY KEY, day TEXT NOT NULL UNIQUE, keyword TEXT NOT NULL UNIQUE COLLATE NOCASE,
  content TEXT NOT NULL, evidence TEXT NOT NULL, live INTEGER NOT NULL DEFAULT 0 CHECK(live IN (0,1))
);
CREATE TABLE IF NOT EXISTS seo_titles (
  path TEXT PRIMARY KEY, title TEXT NOT NULL, changed TEXT NOT NULL,
  evidence TEXT NOT NULL, prior TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seo_crawls (
  day TEXT PRIMARY KEY, urls TEXT NOT NULL, rules TEXT NOT NULL, findings TEXT NOT NULL DEFAULT '[]',
  cursor INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, summary TEXT
);
