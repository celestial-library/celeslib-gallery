/**
 * Celeslib Webnovel — Shared Type Definitions
 *
 * Interfaces yang merepresentasikan tabel Supabase dan relasi-relasinya.
 * Digunakan di seluruh komponen .astro untuk menghilangkan `: any`.
 */

export type NovelStatus = 'ongoing' | 'completed' | 'hiatus' | 'dropped' | 'pending' | 'rejected';
export type ChapterStatus = 'draft' | 'published' | 'pending';
export type UserRole = 'admin' | 'author' | 'reader' | 'moderator';

// ─── Profiles ────────────────────────────────────────────────
export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  role: UserRole | null;
  created_at: string | null;
}

// ─── Novels ──────────────────────────────────────────────────
export interface Novel {
  id: string;
  title: string;
  slug: string;
  cover_url: string | null;
  banner_url?: string | null;
  description?: string | null;
  status: NovelStatus;
  novel_tags?: {
    tags: {
      name: string;
      slug: string;
    } | {
      name: string;
      slug: string;
    }[];
  }[];
  novel_genres?: {
    genres: {
      name: string;
      slug: string;
    } | {
      name: string;
      slug: string;
    }[];
  }[];
  tags?: string[] | null;
  views: number;
  vote_count?: number;
  author_id: string;
  author_name_override: string | null;
  chapter_count: number;
  latest_chapter_number: number;
  latest_chapter_id?: string | null;
  updated_at: string;
  rating?: number | null;
  type?: string | null;

  // Relasi (opsional, tergantung query select)
  profiles?: Profile | { username: string; avatar_url: string }[] | null;
  chapters?: Chapter[] | null;
  user_library?: { count: number }[] | null;
}

// ─── Novel Votes ─────────────────────────────────────────────
export interface NovelVote {
  id: string;
  user_id: string | null;
  ip_address?: string | null;
  novel_id: string;
  chapter_id?: string | null;
  created_at: string;
}

export interface VoteLog {
  id: string;
  user_id: string | null;
  ip_address?: string | null;
  novel_id: string;
  chapter_id?: string | null;
  action: string;
  created_at: string;
}

export interface VoteLock {
  id: string;
  user_id?: string | null;
  ip_address?: string | null;
  locked_until: string;
  created_at: string;
}

// ─── Chapters ────────────────────────────────────────────────
export interface Chapter {
  id: string;
  novel_id: string;
  chapter_number: number;
  title: string | null;
  volume: string | null;
  content: string | null;
  word_count?: number;
  published_at?: string;
  created_at: string;
  status: ChapterStatus;
  is_premium?: boolean;
}

// ─── Comments ────────────────────────────────────────────────
export interface CommentLike {
  id: string | null;
  user_id: string;
}

export interface Comment {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  novel_id: string | null;
  chapter_id: string | null;
  parent_id: string | null;
  profiles: Profile | null;
  comment_likes: CommentLike[];
  likes_count?: number;
  liked_by_me?: boolean;
  is_my_comment?: boolean;
}

// ─── Reading History ─────────────────────────────────────────
export interface ReadingHistoryItem {
  updated_at: string;
  novels: Pick<Novel, 'title' | 'slug' | 'cover_url' | 'banner_url'> | null;
  chapters: Pick<Chapter, 'id' | 'chapter_number' | 'title'> | null;
}

// ─── Chapter with Novel relation (for read page) ─────────────
export interface ChapterWithNovel extends Chapter {
  novels: Pick<Novel, 'id' | 'title' | 'slug' | 'cover_url'> | null;
}

// ─── Library Page Types ──────────────────────────────────────

/** Minimal chapter data returned inside library novel queries */
export interface LibraryChapter {
  id: string;
  chapter_number: number;
  created_at: string;
}

/** Novel shape as nested inside library/history queries */
export interface LibraryNovel {
  id: string;
  title: string;
  slug: string;
  cover_url: string | null;
  banner_url: string | null;
  status: string;
  views: number;
  vote_count: number;
  chapter_count: number;
  latest_chapter_number: number;
  updated_at: string;
  author_id: string;
  author_name_override: string | null;
  novel_tags?: {
    tags: {
      name: string;
      slug: string;
    };
  }[];
  tags?: string[] | null;
  saves_count?: number;
  description: string | null;
  latest_chapter_id?: string | null;
  chapters?: LibraryChapter[];
}

/** Raw row from user_library table (with nested novels) */
export interface LibraryRow {
  id: string;
  created_at: string;
  novels: LibraryNovel | LibraryNovel[];
}

/** Raw row from reading_history table (with nested novels) */
export interface HistoryRow {
  id: string;
  updated_at: string;
  last_chapter_id: string | null;
  novels: LibraryNovel | LibraryNovel[];
}

/** Normalised display item used in the library page template */
export interface LibraryDisplayItem {
  id: string;
  created_at: string;
  updated_at: string | null;
  last_chapter_id: string | null;
  isHistory: boolean;
  novel: LibraryNovel;
}

// ─── Admin Dashboard Types ───────────────────────────────────

/** Chapter activity item in admin dashboard (from select: title, created_at, novels(title)) */
export interface AdminChapterActivity {
  title: string | null;
  volume: string | null;
  created_at: string;
  novels: { title: string } | null;
}

/** New user item in admin dashboard (from select: username, created_at) */
export interface AdminUserActivity {
  username: string | null;
  created_at: string;
}

/** Novel activity item in admin dashboard (from select: title, created_at) */
export interface AdminNovelActivity {
  title: string;
  created_at: string;
}
