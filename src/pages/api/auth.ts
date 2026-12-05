import type { APIRoute } from 'astro';
import { fail, json, readJson, route } from '../../lib/api';
import { getProfile } from '../../lib/db';
import { SESSION_COOKIE, localMode } from '../../lib/session';

export const prerender = false;

export const POST: APIRoute = route(async ({ request, url, cookies }) => {
  const action = url.searchParams.get('action');

  if (action === 'signout') {
    cookies.delete(SESSION_COOKIE, { path: '/' });
    return new Response(null, { status: 303, headers: { location: '/' } });
  }

  if (action !== 'login') return fail(400, 'Aksi tidak dikenal.');
  if (!localMode()) return fail(403, 'Login lokal tidak tersedia saat Clerk aktif.');

  const body = await readJson<{ id?: string }>(request);
  if (!body.id) return fail(400, 'Akun tidak dipilih.');

  const profile = await getProfile(body.id);
  if (!profile) return fail(404, 'Akun demo tidak ditemukan.');

  cookies.set(SESSION_COOKIE, profile.id, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: 60 * 60 * 24 * 30,
  });

  return json({ ok: true, user: { id: profile.id, username: profile.username, role: profile.role } });
});
