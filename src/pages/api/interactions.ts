import type { APIRoute } from 'astro';
import { json, readJson, route } from '../../lib/api';
import { toggleInteraction } from '../../lib/db';
import { requireUser } from '../../lib/session';

export const prerender = false;

interface Body {
  kind?: 'like' | 'favorite';
  collectionId?: string;
}

export const POST: APIRoute = route(async (context) => {
  const user = await requireUser(context);
  const body = await readJson<Body>(context.request);
  if (body.kind !== 'like' && body.kind !== 'favorite') {
    return json({ error: 'Jenis interaksi tidak valid.' }, 400);
  }
  if (!body.collectionId) return json({ error: 'Koleksi tidak ditentukan.' }, 400);

  const result = await toggleInteraction(body.kind, user.id, body.collectionId);
  return json(result);
});
