import type { APIContext, APIRoute } from 'astro';
import { HttpError } from './session';

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

export function fail(status: number, message: string): Response {
  return json({ error: message }, status);
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, 'Body JSON tidak valid.');
  }
}

/** Wraps an API handler so thrown HttpErrors become clean JSON responses. */
export function route(handler: (context: APIContext) => Promise<Response>): APIRoute {
  return async (context) => {
    try {
      return await handler(context);
    } catch (error) {
      if (error instanceof HttpError) return fail(error.status, error.message);
      console.error('[api]', error);
      return fail(500, 'Terjadi kesalahan pada server.');
    }
  };
}

export function requireString(value: unknown, field: string, max = 2000): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `Field "${field}" wajib diisi.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) throw new HttpError(400, `Field "${field}" terlalu panjang.`);
  return trimmed;
}
