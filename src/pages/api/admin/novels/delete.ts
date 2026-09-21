import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';

async function handleDelete({ request, locals }: { request: Request; locals: App.Locals }) {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda belum login.' }), { status: 401 });
  }

  try {
    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', auth.userId)
      .single();

    if (profileErr || profile?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Akses ditolak. Hanya admin yang diizinkan.' }), { status: 403 });
    }

    const body = await request.json().catch(() => null) as any;
    if (!body || !body.novel_id) {
      return new Response(JSON.stringify({ error: 'Payload tidak valid: novel_id diperlukan.' }), { status: 400 });
    }

    const { novel_id } = body as { novel_id: string };

    const { error: deleteErr } = await supabaseAdmin
      .from('novels')
      .delete()
      .eq('id', novel_id);

    if (deleteErr) {
      throw new Error(`Gagal menghapus novel: ${deleteErr.message}`);
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'Novel beserta seluruh bab dan data terkait berhasil dihapus.',
      novel_id,
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/admin/novels/delete Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
}

export const POST: APIRoute = handleDelete;
export const DELETE: APIRoute = handleDelete;
