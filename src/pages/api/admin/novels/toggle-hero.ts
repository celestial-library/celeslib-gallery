import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';

async function handleToggle({ request, locals }: { request: Request; locals: App.Locals }) {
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
    if (!body || !body.novel_id || typeof body.is_featured !== 'boolean') {
      return new Response(JSON.stringify({ error: 'Payload tidak valid: novel_id dan is_featured diperlukan.' }), { status: 400 });
    }

    const { novel_id, is_featured } = body as { novel_id: string; is_featured: boolean };

    const { error: updateErr } = await supabaseAdmin
      .from('novels')
      .update({ is_featured })
      .eq('id', novel_id);

    if (updateErr) {
      throw new Error(`Gagal mengupdate status hero: ${updateErr.message}`);
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'Status hero berhasil diupdate.',
      novel_id,
      is_featured
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/admin/novels/toggle-hero Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
}

export const POST: APIRoute = handleToggle;
