import type { APIRoute } from 'astro';
import { json, route } from '../../../lib/api';
import { deleteComment } from '../../../lib/db';
import { requireUser } from '../../../lib/session';

export const prerender = false;

export const DELETE: APIRoute = route(async (context) => {
  const user = await requireUser(context);
  const id = context.params.id;
  if (!id) return json({ error: 'Komentar tidak ditemukan.' }, 404);

  const owner = await deleteComment(id);
  if (!owner) return json({ error: 'Komentar tidak ditemukan.' }, 404);
  if (owner.user_id !== user.id && user.role !== 'admin') {
    return json({ error: 'Tidak boleh menghapus komentar orang lain.' }, 403);
  }
  return json({ ok: true });
});
