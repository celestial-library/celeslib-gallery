export type Role = 'admin' | 'member';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: Role;
  created_at: string;
}

/** The authenticated principal for the current request. */
export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: Role;
}

export type CollectionStatus = 'published' | 'draft';
export type CollectionVisibility = 'public' | 'unlisted';

export interface Collection {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  location: string | null;
  taken_on: string | null;
  status: CollectionStatus;
  visibility: CollectionVisibility;
  is_featured: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  photo_count: number;
  like_count: number;
  favorite_count: number;
  view_count: number;
  liked_by_me?: number;
  favorited_by_me?: number;
}

export interface Photo {
  id: string;
  collection_id: string;
  url: string;
  thumb_url: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
  sort_order: number;
  created_at: string;
}

export interface Comment {
  id: string;
  collection_id: string;
  user_id: string;
  body: string;
  parent_id: string | null;
  created_at: string;
  author_name: string | null;
  author_username: string | null;
  author_avatar: string | null;
}

export interface CollectionWithPhotos extends Collection {
  photos: Photo[];
}

export type CollectionSort = 'latest' | 'oldest' | 'popular' | 'loved' | 'title';

export interface ListCollectionsOptions {
  q?: string;
  sort?: CollectionSort;
  featuredOnly?: boolean;
  includeDrafts?: boolean;
  limit?: number;
  offset?: number;
  userId?: string | null;
}
