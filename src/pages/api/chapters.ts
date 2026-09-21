import type { APIRoute } from 'astro';
import { supabaseAdmin, supabase } from '../../lib/supabase';

async function verifyAccess(userId: string, novelId: string) {
  const [ { data: profile }, { data: novel } ] = await Promise.all([
    supabaseAdmin.from('profiles').select('role').eq('id', userId).single(),
    supabaseAdmin.from('novels').select('author_id').eq('id', novelId).single()
  ]);

  if (profile?.role === 'admin') return true;
  return novel?.author_id === userId;
}

async function syncNovelStats(novelId: string) {
  try {
    const { data: chapters, count } = await supabaseAdmin
      .from('chapters')
      .select('chapter_number', { count: 'exact' })
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false })
      .limit(1);

    const exactCount = count || 0;
    const latestNumber = chapters?.[0]?.chapter_number || 0;

    await supabaseAdmin
      .from('novels')
      .update({
        chapter_count: exactCount,
        latest_chapter_number: latestNumber,
        updated_at: new Date().toISOString()
      })
      .eq('id', novelId);
  } catch (e) {
    console.error('Failed to sync novel stats:', e);
  }
}

// GET: Ambil Daftar Bab (TOC)
export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const novelId = url.searchParams.get('novelId');

  if (!novelId) {
    return new Response(JSON.stringify({ error: 'Parameter novelId diperlukan' }), { status: 400 });
  }

  try {
    const { data, error } = await supabase
      .from('chapters')
      .select('id, chapter_number, title, volume, created_at')
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: true });

    if (error) throw new Error(error.message);

    return new Response(JSON.stringify(data), { status: 200, headers: {
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
    }});
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};

// POST: Tambah Bab Baru
export const POST: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda belum login.' }), { status: 401 });
  }

  try {
    const formData = await request.formData();
    const novel_id = formData.get('novel_id')?.toString();
    const title = formData.get('title')?.toString()?.trim();
    const content = formData.get('content')?.toString()?.trim();
    const chapter_number = parseFloat(formData.get('chapter_number')?.toString() || '0');
    const volume = formData.get('volume')?.toString() || null;
    let status = formData.get('status')?.toString() || 'draft';
    if (status === 'pending') status = 'published';
    const redirect_url = formData.get('redirect_url')?.toString();

    if (!novel_id || !title || !content) {
      return new Response(JSON.stringify({ error: 'Judul dan isi bab wajib diisi!' }), { status: 400 });
    }

    const hasAccess = await verifyAccess(auth.userId, novel_id);
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Anda tidak memiliki hak akses pada novel ini.' }), { status: 403 });
    }

    const { data: newChapter, error } = await supabaseAdmin
      .from('chapters')
      .insert({
        novel_id,
        title,
        content,
        chapter_number,
        volume,
        status
      })
      .select('id')
      .single();

    if (error) throw new Error(error.message);

    await syncNovelStats(novel_id);

    return new Response(JSON.stringify({ 
      success: true, 
      chapter_id: newChapter?.id,
      redirect: redirect_url || `/author/novel/${novel_id}`
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/chapters POST Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};

// PUT: Perbarui Bab yang Sudah Ada
export const PUT: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda belum login.' }), { status: 401 });
  }

  try {
    const formData = await request.formData();
    const chapter_id = formData.get('chapter_id')?.toString();
    const title = formData.get('title')?.toString()?.trim();
    const content = formData.get('content')?.toString()?.trim();
    const chapter_number = parseFloat(formData.get('chapter_number')?.toString() || '0');
    const volume = formData.get('volume')?.toString() || null;
    let status = formData.get('status')?.toString() || 'draft';
    if (status === 'pending') status = 'published';
    const redirect_url = formData.get('redirect_url')?.toString();

    if (!chapter_id || !title || !content) {
      return new Response(JSON.stringify({ error: 'ID, judul, dan isi bab wajib diisi!' }), { status: 400 });
    }

    const { data: existingChapter, error: fetchErr } = await supabaseAdmin
      .from('chapters')
      .select('novel_id')
      .eq('id', chapter_id)
      .single();

    if (fetchErr || !existingChapter) {
      return new Response(JSON.stringify({ error: 'Bab tidak ditemukan.' }), { status: 404 });
    }

    const hasAccess = await verifyAccess(auth.userId, existingChapter.novel_id);
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Anda tidak memiliki hak akses pada bab ini.' }), { status: 403 });
    }

    const { error: updateErr } = await supabaseAdmin
      .from('chapters')
      .update({
        title,
        content,
        chapter_number,
        volume,
        status
      })
      .eq('id', chapter_id);

    if (updateErr) throw new Error(updateErr.message);

    await syncNovelStats(existingChapter.novel_id);

    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Bab berhasil diperbarui.',
      redirect: redirect_url || `/author/novel/${existingChapter.novel_id}`
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/chapters PUT Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};

// DELETE: Hapus Bab
export const DELETE: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda belum login.' }), { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get('id');

    if (!chapterId) {
      return new Response(JSON.stringify({ error: 'Parameter ID bab tidak disertakan.' }), { status: 400 });
    }

    const { data: existingChapter, error: fetchErr } = await supabaseAdmin
      .from('chapters')
      .select('novel_id')
      .eq('id', chapterId)
      .single();

    if (fetchErr || !existingChapter) {
      return new Response(JSON.stringify({ error: 'Bab tidak ditemukan.' }), { status: 404 });
    }

    const hasAccess = await verifyAccess(auth.userId, existingChapter.novel_id);
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Anda tidak memiliki hak akses menghapus bab ini.' }), { status: 403 });
    }

    const { error: delErr } = await supabaseAdmin
      .from('chapters')
      .delete()
      .eq('id', chapterId);

    if (delErr) throw new Error(delErr.message);

    await syncNovelStats(existingChapter.novel_id);

    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Bab berhasil dihapus.' 
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/chapters DELETE Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};