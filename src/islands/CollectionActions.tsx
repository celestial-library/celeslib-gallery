import { useState } from 'react';
import type { SessionUser } from '../lib/types';

interface Props {
  collectionId: string;
  initialLiked: boolean;
  initialFavorited: boolean;
  likeCount: number;
  favoriteCount: number;
  user: SessionUser | null;
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M20.8 5.6a5.4 5.4 0 0 0-7.7 0L12 6.7l-1.1-1.1a5.4 5.4 0 1 0-7.7 7.7L12 22l8.8-8.7a5.4 5.4 0 0 0 0-7.7Z" />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export default function CollectionActions({
  collectionId,
  initialLiked,
  initialFavorited,
  likeCount,
  favoriteCount,
  user,
}: Props) {
  const [liked, setLiked] = useState(initialLiked);
  const [favorited, setFavorited] = useState(initialFavorited);
  const [likes, setLikes] = useState(likeCount);
  const [favorites, setFavorites] = useState(favoriteCount);
  const [pending, setPending] = useState<'like' | 'favorite' | null>(null);

  async function toggle(kind: 'like' | 'favorite') {
    if (!user) {
      window.location.href = `/?login=1&next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    if (pending) return;
    setPending(kind);
    try {
      const res = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, collectionId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        window.galleryToast?.(body.error || 'Gagal menyimpan.', 'error');
        return;
      }
      const data = (await res.json()) as { active: boolean; count: number };
      if (kind === 'like') {
        setLiked(data.active);
        setLikes(data.count);
      } else {
        setFavorited(data.active);
        setFavorites(data.count);
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => toggle('like')}
        disabled={pending === 'like'}
        aria-pressed={liked}
        className={`btn btn-sm border transition ${
          liked
            ? 'border-rose-500/30 bg-rose-500/10 text-rose-500 dark:text-rose-300'
            : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:border-white/25 dark:hover:text-white'
        }`}
      >
        <HeartIcon filled={liked} />
        <span className="tabular-nums">{likes}</span>
        <span className="sr-only">suka</span>
      </button>

      <button
        type="button"
        onClick={() => toggle('favorite')}
        disabled={pending === 'favorite'}
        aria-pressed={favorited}
        className={`btn btn-sm border transition ${
          favorited
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
            : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:border-white/25 dark:hover:text-white'
        }`}
      >
        <BookmarkIcon filled={favorited} />
        <span className="tabular-nums">{favorites}</span>
        <span className="sr-only">simpan</span>
      </button>
    </div>
  );
}
