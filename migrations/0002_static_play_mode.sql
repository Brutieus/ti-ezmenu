-- Add 'static' play_mode option to screens table (migrations/0002_static_play_mode.sql)
PRAGMA foreign_keys = OFF;

CREATE TABLE screens_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  play_mode TEXT NOT NULL DEFAULT 'loop' CHECK (play_mode IN ('loop', 'browse', 'static')),
  rotation INTEGER NOT NULL DEFAULT 0 CHECK (rotation IN (0, 90, 270)),
  fit_mode TEXT NOT NULL DEFAULT 'contain' CHECK (fit_mode IN ('contain', 'cover')),
  bg_color TEXT NOT NULL DEFAULT '#0D0B09',
  crossfade INTEGER NOT NULL DEFAULT 1 CHECK (crossfade IN (0, 1)),
  content_version INTEGER NOT NULL DEFAULT 1,
  token_hash TEXT UNIQUE,
  paired_at TEXT,
  last_seen_at TEXT,
  platform TEXT,
  app_version TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO screens_new (
  id, user_id, name, play_mode, rotation, fit_mode, bg_color, crossfade,
  content_version, token_hash, paired_at, last_seen_at, platform, app_version, created_at, updated_at
)
SELECT
  id, user_id, name, play_mode, rotation, fit_mode, bg_color, crossfade,
  content_version, token_hash, paired_at, last_seen_at, platform, app_version, created_at, updated_at
FROM screens;

DROP TABLE screens;
ALTER TABLE screens_new RENAME TO screens;
CREATE INDEX IF NOT EXISTS idx_screens_user ON screens(user_id);

PRAGMA foreign_keys = ON;
