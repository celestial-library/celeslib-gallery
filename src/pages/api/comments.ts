import type { APIRoute } from 'astro';
import { json, readJson, route } from '../../lib/api';
import { addComment, listComments } from '../../lib/db';
import { requireUser } from '../../lib/session';

export const prerender = false;

export const GET: APIRoute = route(async ({ url }) => {
  const collectionId = url.searchParams.get('collectionId');
  if (!collectionId) return json({ error: 'collectionId wajib diisi.' }, 400);
  return json({ comments: await listComments(collectionId) });
});

export const POST: APIRoute = route(async (context) => {
  const user = await requireUser(context);
  const body = await readJson<{ collectionId?: string; body?: string }>(context.request);

  if (!body.collectionId) return json({ error: 'Koleksi tidak ditentukan.' }, 400);
  const text = (body.body ?? '').trim();
  if (!text) return json({ error: 'Komentar tidak boleh kosong.' }, 400);
  if (text.length > 1200) return json({ error: 'Komentar terlalu panjang (maks 1200 karakter).' }, 400);

  const comment = await addComment({
    collection_id: body.collectionId,
    user_id: user.id,
    body: text,
  });
  return json({ comment }, 201);
});
