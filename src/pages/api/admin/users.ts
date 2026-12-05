import type { APIRoute } from 'astro';
import { json, readJson, route } from '../../../lib/api';
import { setRole } from '../../../lib/db';
import { requireAdmin } from '../../../lib/session';

export const prerender = false;

export const PATCH: APIRoute = route(async (context) => {
  const admin = await requireAdmin(context);
  const body = await readJson<{ id?: string; role?: 'admin' | 'member' }>(context.request);

  if (!body.id) return json({ error: 'ID pengguna wajib diisi.' }, 400);
  if (body.role !== 'admin' && body.role !== 'member') return json({ error: 'Role tidak valid.' }, 400);
  if (body.id === admin.id) return json({ error: 'Tidak dapat mengubah role akun sendiri.' }, 400);

  const updated = await setRole(body.id, body.role);
  if (!updated) return json({ error: 'Pengguna tidak ditemukan.' }, 404);
  return json({ ok: true });
});
