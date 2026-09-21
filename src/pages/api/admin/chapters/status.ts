import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';

async function syncNovelStats(novelId: string) {
  try {
    const { data: chapters } = await supabaseAdmin
      .from('chapters')
      .select('chapter_number')
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false });

    const count = chapters?.length || 0;
    const latestNumber = chapters?.[0]?.chapter_number || 0;

    await supabaseAdmin
      .from('novels')
      .update({
        chapter_count: count,
        latest_chapter_number: latestNumber,
        updated_at: new Date().toISOString(),
      })
      .eq('id', novelId);
  } catch (err: unknown) {
    console.error('Failed to sync novel stats after status update:', err);
  }
}

export const POST: APIRoute = async ({ request, locals }) => {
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
    if (!body || !body.novel_id || !Array.isArray(body.chapter_ids) || body.chapter_ids.length === 0) {
      return new Response(JSON.stringify({ error: 'Payload tidak valid: novel_id dan chapter_ids diperlukan.' }), { status: 400 });
    }

    const { novel_id, chapter_ids, status } = body as {
      novel_id: string;
      chapter_ids: string[];
      status: 'draft' | 'published';
    };

    if (status !== 'draft' && status !== 'published') {
      return new Response(JSON.stringify({ error: "Status harus bernilai 'draft' atau 'published'." }), { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {
      status,
    };

    if (status === 'published') {
      updatePayload.published_at = new Date().toISOString();
    }

    const { error: updateErr } = await supabaseAdmin
      .from('chapters')
      .update(updatePayload)
      .in('id', chapter_ids)
      .eq('novel_id', novel_id);

    if (updateErr) {
      throw new Error(`Gagal memperbarui status bab: ${updateErr.message}`);
    }

    await syncNovelStats(novel_id);

    return new Response(JSON.stringify({
      success: true,
      message: `Berhasil mengubah status ${chapter_ids.length} bab menjadi ${status}.`,
      updated_count: chapter_ids.length,
      status,
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/admin/chapters/status POST Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};
