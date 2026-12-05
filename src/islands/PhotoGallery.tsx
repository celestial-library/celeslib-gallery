import { useCallback, useEffect, useRef, useState } from 'react';
import type { Photo } from '../lib/types';

interface Props {
  photos: Photo[];
  title: string;
}

export default function PhotoGallery({ photos, title }: Props) {
  const [index, setIndex] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = index !== null;

  const close = useCallback(() => setIndex(null), []);
  const next = useCallback(() => setIndex((i) => (i === null ? i : (i + 1) % photos.length)), [photos.length]);
  const prev = useCallback(
    () => setIndex((i) => (i === null ? i : (i - 1 + photos.length) % photos.length)),
    [photos.length]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') next();
      if (event.key === 'ArrowLeft') prev();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, close, next, prev]);

  if (!photos.length) {
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-zinc-300 py-24 text-sm text-zinc-500 dark:border-white/10">
        Belum ada foto di koleksi ini.
      </div>
    );
  }

  const active = index !== null ? photos[index] : null;

  return (
    <>
      <div className="masonry [column-fill:_balance]">
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setIndex(i)}
            className="group mb-4 block w-full break-inside-avoid overflow-hidden rounded-lg bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-ink-850"
            aria-label={`Buka foto ${i + 1} dari ${photos.length}`}
          >
            <img
              src={photo.thumb_url || photo.url}
              alt={photo.caption || `${title} — foto ${i + 1}`}
              width={photo.width ?? 1200}
              height={photo.height ?? 1500}
              loading={i < 6 ? 'eager' : 'lazy'}
              decoding="async"
              className="w-full transition duration-500 group-hover:opacity-90"
            />
          </button>
        ))}
      </div>

      {active && (
        <div
          className="fixed inset-0 z-100 flex flex-col bg-black/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Penampil foto — ${title}`}
        >
          <div className="flex items-center justify-between px-4 py-3 text-white/70">
            <span className="text-xs tabular-nums">
              {(index ?? 0) + 1} / {photos.length}
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 hover:text-white"
              aria-label="Tutup"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-2">
            <img
              src={active.url}
              alt={active.caption || `${title} — foto ${(index ?? 0) + 1}`}
              className="max-h-full max-w-full object-contain"
            />

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                  aria-label="Foto sebelumnya"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5">
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={next}
                  className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                  aria-label="Foto berikutnya"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              </>
            )}
          </div>

          {active.caption && (
            <p className="mx-auto max-w-2xl px-6 pb-6 text-center text-sm text-white/70">{active.caption}</p>
          )}
        </div>
      )}
    </>
  );
}
