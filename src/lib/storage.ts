// @ts-ignore - provided by the Cloudflare adapter at runtime
import { env } from 'cloudflare:workers';

/** R2 binding for uploaded media. Seed images are static files and never live here. */
export function bucket(): R2Bucket {
  const bindings = env as unknown as { ASSETS_BUCKET?: R2Bucket };
  if (!bindings.ASSETS_BUCKET) throw new Error('Binding R2 "ASSETS_BUCKET" tidak tersedia.');
  return bindings.ASSETS_BUCKET;
}

/** `/media/photos/<uuid>.jpg` -> `photos/<uuid>.jpg`; anything else (seed files) -> null. */
export function keyFromUrl(url: string): string | null {
  return url.startsWith('/media/') ? url.slice('/media/'.length) : null;
}

/**
 * Best-effort removal of uploaded objects. Storage failures must not roll back a
 * database delete that already happened, so they are logged and swallowed.
 */
export async function deleteMedia(urls: string[]): Promise<number> {
  const keys = urls.map(keyFromUrl).filter((key): key is string => Boolean(key));
  if (keys.length === 0) return 0;
  try {
    const store = bucket();
    await Promise.all(keys.map((key) => store.delete(key)));
    return keys.length;
  } catch (error) {
    console.error('[storage] gagal menghapus objek R2', keys, error);
    return 0;
  }
}
