import type { APIRoute } from 'astro';
import { json, readJson, requireString, route } from '../../../lib/api';
import { createCollection, deleteCollection, updateCollection } from '../../../lib/db';
import { requireAdmin } from '../../../lib/session';
import { deleteMedia } from '../../../lib/storage';

export const prerender = false;

interface Body {
  id?: string;
  title?: string;
  description?: string;
  location?: string;
  taken_on?: string;
  status?: 'published' | 'draft';
  visibility?: 'public' | 'unlisted';
  is_featured?: boolean;
  cover_url?: string | null;
}

function toInput(body: Body) {
  return {
    title: requireString(body.title, 'judul', 120),
    description: body.description ?? null,
    location: body.location ?? null,
    taken_on: body.taken_on || null,
    status: body.status === 'draft' ? ('draft' as const) : ('published' as const),
    visibility: body.visibility === 'unlisted' ? ('unlisted' as const) : ('public' as const),
    is_featured: Boolean(body.is_featured),
    cover_url: body.cover_url ?? null,
  };
}

export const POST: APIRoute = route(async (context) => {
  const admin = await requireAdmin(context);
  const body = await readJson<Body>(context.request);
  const collection = await createCollection(toInput(body), admin.id);
  return json({ collection }, 201);
});

export const PATCH: APIRoute = route(async (context) => {
  await requireAdmin(context);
  const body = await readJson<Body>(context.request);
  if (!body.id) return json({ error: 'ID koleksi wajib diisi.' }, 400);
  const collection = await updateCollection(body.id, toInput(body));
  if (!collection) return json({ error: 'Koleksi tidak ditemukan.' }, 404);
  return json({ collection });
});

export const DELETE: APIRoute = route(async (context) => {
  await requireAdmin(context);
  const id = context.url.searchParams.get('id');
  if (!id) return json({ error: 'ID koleksi wajib diisi.' }, 400);
  const urls = await deleteCollection(id);
  await deleteMedia(urls);
  return json({ ok: true, removed: urls.length });
});
