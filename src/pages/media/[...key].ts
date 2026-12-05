// @ts-ignore - provided by the Cloudflare adapter at runtime
import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * Serves objects uploaded to R2. Keys are generated server-side
 * (`photos/<uuid>.<ext>`), so the path is never user-controlled input.
 */
export const GET: APIRoute = async ({ params }) => {
  const key = params.key;
  if (!key) return new Response('Not found', { status: 404 });

  const bindings = env as unknown as { ASSETS_BUCKET?: R2Bucket };
  if (!bindings.ASSETS_BUCKET) return new Response('Storage unavailable', { status: 503 });

  const object = await bindings.ASSETS_BUCKET.get(key);
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');

  return new Response(object.body, { headers });
};
