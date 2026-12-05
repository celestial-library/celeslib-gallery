import { useState } from 'react';
import { timeAgo } from '../lib/date';
import type { Comment, SessionUser } from '../lib/types';

interface Props {
  collectionId: string;
  initialComments: Comment[];
  user: SessionUser | null;
}

export default function CommentSection({ collectionId, initialComments, user }: Props) {
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: { preventDefault: () => void }) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;

    if (!user) {
      window.location.href = `/?login=1&next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ collectionId, body }),
      });
      const data = (await res.json().catch(() => ({}))) as { comment?: Comment; error?: string };
      if (!res.ok || !data.comment) {
        setError(data.error || 'Komentar gagal dikirim.');
        return;
      }
      setComments((prev) => [...prev, data.comment!]);
      setDraft('');
    } catch {
      setError('Jaringan bermasalah. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const res = await fetch(`/api/comments/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error || 'Gagal menghapus komentar.');
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <section className="mt-14 border-t rule pt-8" aria-labelledby="comments-heading">
      <div className="flex items-baseline justify-between">
        <h2 id="comments-heading" className="display text-xl text-zinc-900 dark:text-white">
          Diskusi
        </h2>
        <span className="text-xs tabular-nums text-zinc-500">{comments.length} komentar</span>
      </div>

      <form onSubmit={submit} className="mt-5">
        <label htmlFor="comment-body" className="sr-only">
          Tulis komentar
        </label>
        <textarea
          id="comment-body"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={3}
          maxLength={1200}
          placeholder={user ? `Tulis sesuatu, ${user.displayName.split(' ')[0]}…` : 'Masuk untuk ikut berdiskusi.'}
          className="input resize-none"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-[11px] text-zinc-500">
            {error ? <span className="text-red-500">{error}</span> : `${draft.length}/1200`}
          </p>
          <button type="submit" disabled={busy || !draft.trim()} className="btn btn-primary btn-sm">
            {busy ? 'Mengirim…' : 'Kirim'}
          </button>
        </div>
      </form>

      <ul className="mt-8 space-y-6">
        {comments.map((comment) => {
          const canDelete = user && (user.id === comment.user_id || user.role === 'admin');
          const name = comment.author_name || comment.author_username || 'Pengguna';
          return (
            <li key={comment.id} className="flex gap-3">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-white dark:text-ink-950">
                {name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-white">{name}</span>
                  <span className="text-[11px] text-zinc-500">{timeAgo(comment.created_at)}</span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => remove(comment.id)}
                      className="ml-auto text-[11px] text-zinc-400 transition hover:text-red-500"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {comment.body}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      {comments.length === 0 && (
        <p className="mt-6 text-sm text-zinc-500">Belum ada komentar. Jadilah yang pertama.</p>
      )}
    </section>
  );
}
