-- 0001_init.sql — schema for the gallery D1 database.
--
-- Kept in sync with the SCHEMA constant in src/lib/db.ts: that one runs at
-- runtime so `npm run dev` works on an empty .wrangler state, this one is what
-- provisions a remote database (`wrangler d1 migrations apply --remote`).
-- Every statement is idempotent, so applying it to a database that already
-- bootstrapped itself at runtime is a no-op.

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  cover_url TEXT,
  location TEXT,
  taken_on TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  visibility TEXT NOT NULL DEFAULT 'public',
  is_featured INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL,
  url TEXT NOT NULL,
  thumb_url TEXT,
  caption TEXT,
  width INTEGER,
  height INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_photos_collection ON photos(collection_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_collections_status ON collections(status, visibility);
CREATE INDEX IF NOT EXISTS idx_collections_created ON collections(created_at DESC);

CREATE TABLE IF NOT EXISTS likes (
  user_id TEXT NOT NULL,
  collection_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, collection_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL,
  collection_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, collection_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  parent_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_comments_collection ON comments(collection_id, created_at);

CREATE TABLE IF NOT EXISTS views (
  collection_id TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
