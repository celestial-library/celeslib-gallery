import type { APIRoute } from 'astro';
import { json, readJson, route } from '../../lib/api';
import { incrementView } from '../../lib/db';

export const prerender = false;

export const POST: APIRoute = route(async ({ request }) => {
  const body = await readJson<{ collectionId?: string }>(request);
  if (!body.collectionId) return json({ error: 'Koleksi tidak ditentukan.' }, 400);
  const count = await incrementView(body.collectionId);
  return json({ count });
});
