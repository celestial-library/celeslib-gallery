// @ts-ignore - provided by the Cloudflare adapter at runtime
import { env } from 'cloudflare:workers';
import type {
  Collection,
  CollectionSort,
  CollectionWithPhotos,
  Comment,
  ListCollectionsOptions,
  Photo,
  Profile,
  Role,
} from './types';
import { seedDatabase } from './seed';

const SCHEMA = `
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
`;

export function getDB(): D1Database {
  const bindings = env as unknown as { DB?: D1Database };
  if (!bindings?.DB) {
    throw new Error(
      'Binding D1 "DB" tidak tersedia. Jalankan lewat `npm run dev` (wrangler) atau `wrangler dev`, bukan `astro dev` polos.'
    );
  }
  return bindings.DB;
}

let bootstrap: Promise<void> | null = null;

/** Creates the schema and seeds demo content on first use of this isolate. */
export function ensureDb(): Promise<void> {
  if (!bootstrap) {
    bootstrap = (async () => {
      const db = getDB();
      const statements = SCHEMA.split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s));
      await db.batch(statements);
      const row = await db
        .prepare('SELECT (SELECT COUNT(*) FROM collections) AS c, (SELECT COUNT(*) FROM photos) AS p')
        .first<{ c: number; p: number }>();
      if (!row || (row.c === 0 && row.p === 0)) {
        await seedDatabase(db);
      }
    })().catch((err) => {
      bootstrap = null;
      throw err;
    });
  }
  return bootstrap;
}

const COLLECTION_COLUMNS = `
  c.id, c.slug, c.title, c.description, c.location, c.taken_on,
  c.status, c.visibility, c.is_featured, c.created_by, c.created_at, c.updated_at,
  COALESCE(c.cover_url, (
    SELECT p.url FROM photos p WHERE p.collection_id = c.id
    ORDER BY p.sort_order ASC, p.created_at ASC LIMIT 1
  )) AS cover_url,
  (SELECT COUNT(*) FROM photos p WHERE p.collection_id = c.id) AS photo_count,
  (SELECT COUNT(*) FROM likes l WHERE l.collection_id = c.id) AS like_count,
  (SELECT COUNT(*) FROM favorites f WHERE f.collection_id = c.id) AS favorite_count,
  COALESCE((SELECT v.count FROM views v WHERE v.collection_id = c.id), 0) AS view_count
`;

const FLAG_COLUMNS = `
  EXISTS(SELECT 1 FROM likes l WHERE l.collection_id = c.id AND l.user_id = ?) AS liked_by_me,
  EXISTS(SELECT 1 FROM favorites f WHERE f.collection_id = c.id AND f.user_id = ?) AS favorited_by_me
`;

function orderBy(sort: CollectionSort | undefined): string {
  switch (sort) {
    case 'oldest':
      return 'c.created_at ASC';
    case 'popular':
      return 'view_count DESC, c.created_at DESC';
    case 'loved':
      return 'like_count DESC, favorite_count DESC, c.created_at DESC';
    case 'title':
      return 'c.title COLLATE NOCASE ASC';
    case 'latest':
    default:
      return 'c.created_at DESC';
  }
}

export async function listCollections(opts: ListCollectionsOptions = {}): Promise<Collection[]> {
  await ensureDb();
  const db = getDB();
  const {
    q,
    sort = 'latest',
    featuredOnly = false,
    includeDrafts = false,
    limit = 24,
    offset = 0,
    userId = null,
  } = opts;

  const where: string[] = [];
  const params: unknown[] = [];
  if (!includeDrafts) {
    where.push("c.status = 'published' AND c.visibility = 'public'");
  }
  if (featuredOnly) where.push('c.is_featured = 1');
  if (q && q.trim()) {
    where.push('(c.title LIKE ? OR c.description LIKE ? OR c.location LIKE ?)');
    const like = `%${q.trim()}%`;
    params.push(like, like, like);
  }

  const flags = userId ? `, ${FLAG_COLUMNS}` : '';
  const flagParams = userId ? [userId, userId] : [];
  const sql = `
    SELECT ${COLLECTION_COLUMNS}${flags}
    FROM collections c
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${orderBy(sort)}
    LIMIT ? OFFSET ?
  `;
  const stmt = db.prepare(sql).bind(...flagParams, ...params, limit, offset);
  const { results } = await stmt.all<Collection>();
  return results ?? [];
}

export async function countCollections(opts: { includeDrafts?: boolean } = {}): Promise<number> {
  await ensureDb();
  const where = opts.includeDrafts ? '' : "WHERE status = 'published' AND visibility = 'public'";
  const row = await getDB()
    .prepare(`SELECT COUNT(*) AS n FROM collections ${where}`)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function getCollectionBySlug(
  slug: string,
  userId: string | null = null
): Promise<CollectionWithPhotos | null> {
  await ensureDb();
  const db = getDB();
  const flags = userId ? `, ${FLAG_COLUMNS}` : '';
  const flagParams = userId ? [userId, userId] : [];
  const collection = await db
    .prepare(
      `SELECT ${COLLECTION_COLUMNS}${flags} FROM collections c WHERE c.slug = ? LIMIT 1`
    )
    .bind(...flagParams, slug)
    .first<Collection>();
  if (!collection) return null;
  const photos = await listPhotos(collection.id);
  return { ...collection, photos };
}

export async function getCollectionById(id: string): Promise<Collection | null> {
  await ensureDb();
  return getDB()
    .prepare(`SELECT ${COLLECTION_COLUMNS} FROM collections c WHERE c.id = ? LIMIT 1`)
    .bind(id)
    .first<Collection>();
}

export async function listPhotos(collectionId: string): Promise<Photo[]> {
  const { results } = await getDB()
    .prepare(
      `SELECT id, collection_id, url, thumb_url, caption, width, height, sort_order, created_at
       FROM photos WHERE collection_id = ? ORDER BY sort_order ASC, created_at ASC`
    )
    .bind(collectionId)
    .all<Photo>();
  return results ?? [];
}

export async function listPhotosForCollections(collectionIds: string[]): Promise<Record<string, Photo[]>> {
  if (!collectionIds.length) return {};
  const placeholders = collectionIds.map(() => '?').join(',');
  const { results } = await getDB()
    .prepare(
      `SELECT id, collection_id, url, thumb_url, caption, width, height, sort_order, created_at
       FROM photos WHERE collection_id IN (${placeholders})
       ORDER BY sort_order ASC, created_at ASC`
    )
    .bind(...collectionIds)
    .all<Photo>();
  const map: Record<string, Photo[]> = {};
  for (const photo of results ?? []) {
    (map[photo.collection_id] ??= []).push(photo);
  }
  return map;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'koleksi';
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const db = getDB();
  let candidate = base;
  for (let i = 2; i < 100; i++) {
    const row = await db
      .prepare('SELECT id FROM collections WHERE slug = ? LIMIT 1')
      .bind(candidate)
      .first<{ id: string }>();
    if (!row || row.id === excludeId) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export interface CollectionInput {
  title: string;
  description?: string | null;
  location?: string | null;
  taken_on?: string | null;
  status?: 'published' | 'draft';
  visibility?: 'public' | 'unlisted';
  is_featured?: boolean;
  cover_url?: string | null;
}

export async function createCollection(input: CollectionInput, userId: string): Promise<Collection> {
  await ensureDb();
  const db = getDB();
  const id = crypto.randomUUID();
  const slug = await uniqueSlug(slugify(input.title));
  await db
    .prepare(
      `INSERT INTO collections (id, slug, title, description, cover_url, location, taken_on, status, visibility, is_featured, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      slug,
      input.title.trim(),
      input.description?.trim() || null,
      input.cover_url ?? null,
      input.location?.trim() || null,
      input.taken_on || null,
      input.status ?? 'published',
      input.visibility ?? 'public',
      input.is_featured ? 1 : 0,
      userId
    )
    .run();
  return (await getCollectionById(id))!;
}

export async function updateCollection(id: string, input: CollectionInput): Promise<Collection | null> {
  await ensureDb();
  const db = getDB();
  const existing = await getCollectionById(id);
  if (!existing) return null;
  const slug =
    input.title.trim() !== existing.title ? await uniqueSlug(slugify(input.title), id) : existing.slug;
  await db
    .prepare(
      `UPDATE collections
       SET title = ?, slug = ?, description = ?, cover_url = ?, location = ?, taken_on = ?,
           status = ?, visibility = ?, is_featured = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(
      input.title.trim(),
      slug,
      input.description?.trim() || null,
      input.cover_url ?? null,
      input.location?.trim() || null,
      input.taken_on || null,
      input.status ?? existing.status,
      input.visibility ?? existing.visibility,
      input.is_featured ? 1 : 0,
      id
    )
    .run();
  return getCollectionById(id);
}

export async function deleteCollection(id: string): Promise<string[]> {
  await ensureDb();
  const db = getDB();
  const photos = await db
    .prepare('SELECT url FROM photos WHERE collection_id = ?')
    .bind(id)
    .all<{ url: string }>();
  await db.batch([
    db.prepare('DELETE FROM photos WHERE collection_id = ?').bind(id),
    db.prepare('DELETE FROM likes WHERE collection_id = ?').bind(id),
    db.prepare('DELETE FROM favorites WHERE collection_id = ?').bind(id),
    db.prepare('DELETE FROM comments WHERE collection_id = ?').bind(id),
    db.prepare('DELETE FROM views WHERE collection_id = ?').bind(id),
    db.prepare('DELETE FROM collections WHERE id = ?').bind(id),
  ]);
  // Returned so the caller can drop the matching R2 objects; the rows are gone either way.
  return (photos.results ?? []).map((row) => row.url);
}

export async function addPhoto(input: {
  collection_id: string;
  url: string;
  thumb_url?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
}): Promise<Photo> {
  await ensureDb();
  const db = getDB();
  const id = crypto.randomUUID();
  const row = await db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM photos WHERE collection_id = ?')
    .bind(input.collection_id)
    .first<{ next: number }>();
  await db
    .prepare(
      `INSERT INTO photos (id, collection_id, url, thumb_url, caption, width, height, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      input.collection_id,
      input.url,
      input.thumb_url ?? null,
      input.caption?.trim() || null,
      input.width ?? null,
      input.height ?? null,
      row?.next ?? 0
    )
    .run();
  await db
    .prepare("UPDATE collections SET updated_at = datetime('now') WHERE id = ?")
    .bind(input.collection_id)
    .run();
  return (await db
    .prepare('SELECT * FROM photos WHERE id = ?')
    .bind(id)
    .first<Photo>())!;
}

export async function deletePhoto(id: string): Promise<{ collection_id: string; url: string; thumb_url: string | null } | null> {
  await ensureDb();
  const db = getDB();
  const photo = await db
    .prepare('SELECT id, collection_id, url, thumb_url FROM photos WHERE id = ?')
    .bind(id)
    .first<{ id: string; collection_id: string; url: string; thumb_url: string | null }>();
  if (!photo) return null;
  await db.batch([
    db.prepare('DELETE FROM photos WHERE id = ?').bind(id),
    db.prepare("UPDATE collections SET updated_at = datetime('now') WHERE id = ?").bind(photo.collection_id),
  ]);
  return photo;
}

export async function reorderPhotos(collectionId: string, orderedIds: string[]): Promise<void> {
  await ensureDb();
  const db = getDB();
  const statements = orderedIds.map((id, index) =>
    db.prepare('UPDATE photos SET sort_order = ? WHERE id = ? AND collection_id = ?').bind(index, id, collectionId)
  );
  if (statements.length) await db.batch(statements);
}

export async function setCover(collectionId: string, url: string | null): Promise<void> {
  await ensureDb();
  await getDB()
    .prepare("UPDATE collections SET cover_url = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(url, collectionId)
    .run();
}

export type ToggleKind = 'like' | 'favorite';

export async function toggleInteraction(
  kind: ToggleKind,
  userId: string,
  collectionId: string
): Promise<{ active: boolean; count: number }> {
  await ensureDb();
  const db = getDB();
  const table = kind === 'like' ? 'likes' : 'favorites';
  const existing = await db
    .prepare(`SELECT 1 AS x FROM ${table} WHERE user_id = ? AND collection_id = ? LIMIT 1`)
    .bind(userId, collectionId)
    .first<{ x: number }>();
  if (existing) {
    await db.prepare(`DELETE FROM ${table} WHERE user_id = ? AND collection_id = ?`).bind(userId, collectionId).run();
  } else {
    await db
      .prepare(`INSERT INTO ${table} (user_id, collection_id) VALUES (?, ?)`)
      .bind(userId, collectionId)
      .run();
  }
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE collection_id = ?`)
    .bind(collectionId)
    .first<{ n: number }>();
  return { active: !existing, count: row?.n ?? 0 };
}

export async function listFavorites(userId: string): Promise<Collection[]> {
  await ensureDb();
  const { results } = await getDB()
    .prepare(
      `SELECT ${COLLECTION_COLUMNS}, ${FLAG_COLUMNS}
       FROM collections c
       JOIN favorites f ON f.collection_id = c.id AND f.user_id = ?
       ORDER BY f.created_at DESC`
    )
    .bind(userId, userId, userId)
    .all<Collection>();
  return results ?? [];
}

export async function listLiked(userId: string): Promise<Collection[]> {
  await ensureDb();
  const { results } = await getDB()
    .prepare(
      `SELECT ${COLLECTION_COLUMNS}, ${FLAG_COLUMNS}
       FROM collections c
       JOIN likes l ON l.collection_id = c.id AND l.user_id = ?
       ORDER BY l.created_at DESC`
    )
    .bind(userId, userId, userId)
    .all<Collection>();
  return results ?? [];
}

export async function listComments(collectionId: string): Promise<Comment[]> {
  await ensureDb();
  const { results } = await getDB()
    .prepare(
      `SELECT cm.id, cm.collection_id, cm.user_id, cm.body, cm.parent_id, cm.created_at,
              p.display_name AS author_name, p.username AS author_username, p.avatar_url AS author_avatar
       FROM comments cm
       LEFT JOIN profiles p ON p.id = cm.user_id
       WHERE cm.collection_id = ?
       ORDER BY cm.created_at ASC`
    )
    .bind(collectionId)
    .all<Comment>();
  return results ?? [];
}

export async function addComment(input: {
  collection_id: string;
  user_id: string;
  body: string;
  parent_id?: string | null;
}): Promise<Comment> {
  await ensureDb();
  const db = getDB();
  const id = crypto.randomUUID();
  await db
    .prepare('INSERT INTO comments (id, collection_id, user_id, body, parent_id) VALUES (?, ?, ?, ?, ?)')
    .bind(id, input.collection_id, input.user_id, input.body.trim(), input.parent_id ?? null)
    .run();
  const row = await db
    .prepare(
      `SELECT cm.id, cm.collection_id, cm.user_id, cm.body, cm.parent_id, cm.created_at,
              p.display_name AS author_name, p.username AS author_username, p.avatar_url AS author_avatar
       FROM comments cm LEFT JOIN profiles p ON p.id = cm.user_id
       WHERE cm.id = ?`
    )
    .bind(id)
    .first<Comment>();
  return row!;
}

export async function deleteComment(id: string): Promise<{ user_id: string } | null> {
  await ensureDb();
  const db = getDB();
  const row = await db.prepare('SELECT user_id FROM comments WHERE id = ?').bind(id).first<{ user_id: string }>();
  if (!row) return null;
  await db.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
  return row;
}

export async function incrementView(collectionId: string): Promise<number> {
  await ensureDb();
  const db = getDB();
  await db
    .prepare(
      `INSERT INTO views (collection_id, count) VALUES (?, 1)
       ON CONFLICT(collection_id) DO UPDATE SET count = count + 1`
    )
    .bind(collectionId)
    .run();
  const row = await db.prepare('SELECT count FROM views WHERE collection_id = ?').bind(collectionId).first<{ count: number }>();
  return row?.count ?? 0;
}

export async function getProfile(id: string): Promise<Profile | null> {
  await ensureDb();
  return getDB().prepare('SELECT * FROM profiles WHERE id = ? LIMIT 1').bind(id).first<Profile>();
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  await ensureDb();
  return getDB()
    .prepare('SELECT * FROM profiles WHERE username = ? LIMIT 1')
    .bind(username.toLowerCase())
    .first<Profile>();
}

export async function listProfiles(): Promise<Profile[]> {
  await ensureDb();
  const { results } = await getDB()
    .prepare('SELECT * FROM profiles ORDER BY created_at ASC')
    .all<Profile>();
  return results ?? [];
}

export async function upsertProfile(input: {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  role?: Role;
}): Promise<Profile> {
  await ensureDb();
  const db = getDB();
  await db
    .prepare(
      `INSERT INTO profiles (id, username, display_name, avatar_url, role)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         display_name = excluded.display_name,
         avatar_url = COALESCE(excluded.avatar_url, profiles.avatar_url)`
    )
    .bind(input.id, input.username.toLowerCase(), input.display_name, input.avatar_url ?? null, input.role ?? 'member')
    .run();
  return (await getProfile(input.id))!;
}

export async function setRole(id: string, role: Role): Promise<boolean> {
  await ensureDb();
  const res = await getDB().prepare('UPDATE profiles SET role = ? WHERE id = ?').bind(role, id).run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function adminStats(): Promise<{
  collections: number;
  photos: number;
  members: number;
  comments: number;
  likes: number;
  views: number;
}> {
  await ensureDb();
  const row = await getDB()
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM collections) AS collections,
        (SELECT COUNT(*) FROM photos) AS photos,
        (SELECT COUNT(*) FROM profiles) AS members,
        (SELECT COUNT(*) FROM comments) AS comments,
        (SELECT COUNT(*) FROM likes) AS likes,
        (SELECT COALESCE(SUM(count), 0) FROM views) AS views`
    )
    .first<{ collections: number; photos: number; members: number; comments: number; likes: number; views: number }>();
  return row ?? { collections: 0, photos: 0, members: 0, comments: 0, likes: 0, views: 0 };
}
