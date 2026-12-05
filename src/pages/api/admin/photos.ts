import type { APIRoute } from 'astro';
import { json, readJson, route } from '../../../lib/api';
import { addPhoto, deletePhoto, getCollectionById, reorderPhotos, setCover } from '../../../lib/db';
import { imageDimensions } from '../../../lib/image';
import { requireAdmin } from '../../../lib/session';
import { bucket, deleteMedia } from '../../../lib/storage';

export const prerender = false;

const MAX_BYTES = 5 * 1024 * 1024;

const SIGNATURES: { ext: string; mime: string; test: (b: Uint8Array) => boolean }[] = [
  { ext: 'jpg', mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', mime: 'image/png', test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: 'gif', mime: 'image/gif', test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
  {
    ext: 'webp',
    mime: 'image/webp',
    test: (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
];

function detect(bytes: Uint8Array) {
  return SIGNATURES.find((sig) => sig.test(bytes)) ?? null;
}

export const POST: APIRoute = route(async (context) => {
  await requireAdmin(context);

  const form = await context.request.formData();
  const collectionId = String(form.get('collectionId') ?? '');
  const file = form.get('file');
  const caption = String(form.get('caption') ?? '');

  if (!collectionId) return json({ error: 'Koleksi tidak ditentukan.' }, 400);
  if (!(file instanceof File)) return json({ error: 'File tidak ditemukan.' }, 400);
  if (file.size === 0) return json({ error: 'File kosong.' }, 400);
  if (file.size > MAX_BYTES) return json({ error: 'Ukuran file melebihi 5 MB.' }, 413);

  const collection = await getCollectionById(collectionId);
  if (!collection) return json({ error: 'Koleksi tidak ditemukan.' }, 404);

  // One read serves both the signature check and the R2 upload; the header
  // parse also gives the real aspect ratio to the grid and the lightbox.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = detect(bytes);
  if (!signature) return json({ error: 'Format tidak didukung. Gunakan JPEG, PNG, GIF, atau WebP.' }, 415);

  const dims = imageDimensions(bytes);

  const key = `photos/${crypto.randomUUID()}.${signature.ext}`;
  await bucket().put(key, bytes, {
    httpMetadata: {
      contentType: signature.mime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const photo = await addPhoto({
    collection_id: collectionId,
    url: `/media/${key}`,
    thumb_url: null,
    caption,
    width: dims?.width ?? null,
    height: dims?.height ?? null,
  });

  return json({ photo }, 201);
});

export const PATCH: APIRoute = route(async (context) => {
  await requireAdmin(context);
  const body = await readJson<{ collectionId?: string; order?: string[]; coverUrl?: string | null }>(
    context.request
  );

  if (body.order && body.collectionId) {
    await reorderPhotos(body.collectionId, body.order);
    return json({ ok: true });
  }
  if (body.collectionId && body.coverUrl !== undefined) {
    await setCover(body.collectionId, body.coverUrl);
    return json({ ok: true });
  }
  return json({ error: 'Tidak ada perubahan yang dikirim.' }, 400);
});

export const DELETE: APIRoute = route(async (context) => {
  await requireAdmin(context);
  const id = context.url.searchParams.get('id');
  if (!id) return json({ error: 'ID foto wajib diisi.' }, 400);

  const photo = await deletePhoto(id);
  if (!photo) return json({ error: 'Foto tidak ditemukan.' }, 404);

  // Only objects we own live under /media/; seed images are static files.
  await deleteMedia([photo.url]);
  return json({ ok: true });
});
