import type { APIRoute } from 'astro';
import { json, route } from '../../lib/api';
import { listCollections } from '../../lib/db';
import { getSessionUser } from '../../lib/session';

export const prerender = false;

export const GET: APIRoute = route(async (context) => {
  const q = context.url.searchParams.get('q') ?? '';
  const user = await getSessionUser(context);
  const limit = Math.min(Number(context.url.searchParams.get('limit') ?? 24) || 24, 60);

  const collections = await listCollections({ q, limit, userId: user?.id ?? null });
  return json({
    query: q,
    collections: collections.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      cover_url: c.cover_url,
      location: c.location,
      photo_count: c.photo_count,
      like_count: c.like_count,
    })),
  });
});
