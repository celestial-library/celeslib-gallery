import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';

interface ChapterBatchItem {
  title: string;
  content: string;
  chapter_number: number | string;
  volume?: string | null;
  status?: 'draft' | 'published';
  is_premium?: boolean;
}

async function syncNovelStats(novelId: string) {
  try {
    const { count, data: chapters } = await supabaseAdmin
      .from('chapters')
      .select('chapter_number', { count: 'exact' })
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false })
      .limit(1);

    const exactCount = count ?? 0;
    const latestNumber = chapters?.[0]?.chapter_number || 0;

    await supabaseAdmin
      .from('novels')
      .update({
        chapter_count: exactCount,
        latest_chapter_number: latestNumber,
        updated_at: new Date().toISOString(),
      })
      .eq('id', novelId);
  } catch (err: unknown) {
    console.error('Failed to sync novel stats after batch chapter insert:', err);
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
    if (!body || !body.novel_id || !Array.isArray(body.chapters) || body.chapters.length === 0) {
      return new Response(JSON.stringify({ error: 'Payload tidak valid: novel_id dan daftar chapters diperlukan.' }), { status: 400 });
    }

    const { novel_id, chapters } = body as { novel_id: string; chapters: ChapterBatchItem[] };

    // Validasi novel eksis
    const { data: novel, error: novelErr } = await supabaseAdmin
      .from('novels')
      .select('id')
      .eq('id', novel_id)
      .single();

    if (novelErr || !novel) {
      return new Response(JSON.stringify({ error: 'Novel tidak ditemukan.' }), { status: 404 });
    }

    // Normalisasi data chapters
    const formattedChapters = chapters.map((ch, idx) => {
      const parsedNumber = typeof ch.chapter_number === 'string' ? parseFloat(ch.chapter_number) : ch.chapter_number;
      return {
        novel_id,
        title: (ch.title || `Chapter ${parsedNumber || idx + 1}`).trim(),
        content: (ch.content || '').trim(),
        chapter_number: isNaN(parsedNumber) ? idx + 1 : parsedNumber,
        volume: ch.volume?.trim() || null,
        status: ch.status === 'published' ? 'published' : 'draft',
        is_premium: Boolean(ch.is_premium || false),
      };
    });

    // Validasi konten bab tidak kosong
    const invalidChapters = formattedChapters.filter(ch => !ch.content || !ch.title);
    if (invalidChapters.length > 0) {
      return new Response(JSON.stringify({
        error: `Terdapat ${invalidChapters.length} bab dengan judul atau isi yang kosong.`,
      }), { status: 400 });
    }

    // Insert dalam chunk aman (50 item per query)
    const CHUNK_SIZE = 50;
    let insertedCount = 0;

    for (let i = 0; i < formattedChapters.length; i += CHUNK_SIZE) {
      const chunk = formattedChapters.slice(i, i + CHUNK_SIZE);
      const { error: insertErr } = await supabaseAdmin
        .from('chapters')
        .insert(chunk);

      if (insertErr) {
        throw new Error(`Gagal menyimpan batch bab: ${insertErr.message}`);
      }

      insertedCount += chunk.length;
    }

    // Sinkronkan statistik novel
    await syncNovelStats(novel_id);

    return new Response(JSON.stringify({
      success: true,
      message: `Berhasil menambahkan ${insertedCount} bab.`,
      inserted_count: insertedCount,
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/admin/chapters/batch POST Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};
