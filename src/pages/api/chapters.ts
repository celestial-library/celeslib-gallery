import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
import { syncNovelStats } from '../../lib/db/novels';
import { sanitizeChapterContent } from '../../lib/sanitize';

function getSafeRedirectUrl(url: string | undefined | null, fallback: string): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    try {
      const base = 'http://localhost';
      const parsed = new URL(trimmed, base);
      if (parsed.origin === base && parsed.pathname.startsWith('/') && !parsed.pathname.startsWith('//')) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {}
  }
  return fallback;
}

async function verifyAccess(userId: string, userRole: string, novelId: string) {
  const { data: novel } = await supabaseAdmin.from('novels').select('author_id').eq('id', novelId).single();

  if (userRole === 'admin') return true;
  return novel?.author_id === userId;
}

// GET: Ambil Daftar Bab (TOC) dengan Paginasi 7 Item & Infinite Scroll
export const GET: APIRoute = async ({ request, locals }) => {
  const url = new URL(request.url);
  const novelId = url.searchParams.get('novelId');

  if (!novelId) {
    return new Response(JSON.stringify({ error: 'Parameter novelId diperlukan' }), { 
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');
  const sort = (url.searchParams.get('sort') || 'asc').toLowerCase();
  const q = url.searchParams.get('q');

  const limit = limitParam ? Math.min(50, Math.max(1, parseInt(limitParam, 10) || 7)) : 7;
  const offset = offsetParam ? Math.max(0, parseInt(offsetParam, 10) || 0) : 0;

  try {
    const auth = locals.auth();
    const userId = auth?.userId;
    const userRole = (auth?.sessionClaims?.metadata as any)?.role;
    const isAdmin = userRole === 'admin';

    // Verify novel publication status and author authorization
    const { data: novel, error: novErr } = await supabaseAdmin
      .from('novels')
      .select('id, status, author_id')
      .eq('id', novelId)
      .maybeSingle();

    if (novErr || !novel) {
      return new Response(JSON.stringify({ error: 'Novel tidak ditemukan' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const isAuthor = Boolean(userId && novel.author_id === userId);
    const isNovelPublic = novel.status !== 'pending' && novel.status !== 'rejected' && novel.status !== 'draft';

    if (!isAdmin && !isAuthor && !isNovelPublic) {
      return new Response(JSON.stringify({ error: 'Novel tidak ditemukan' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    let query = supabaseAdmin
      .from('chapters')
      .select('id, chapter_number, title, volume, created_at')
      .eq('novel_id', novelId);

    if (!isAdmin && !isAuthor) {
      query = query.eq('status', 'published');
    }

    if (q && q.trim()) {
      const cleanQ = q.trim();
      const numQ = Number(cleanQ);
      const escapedQ = cleanQ.replace(/[%_,]/g, '\\$&');
      if (!Number.isNaN(numQ)) {
        query = query.or(`chapter_number.eq.${numQ},title.ilike.%${escapedQ}%`);
      } else {
        query = query.ilike('title', `%${escapedQ}%`);
      }
    }

    // Ambil limit + 1 baris untuk mendeteksi hasMore tanpa query count terpisah
    query = query
      .order('chapter_number', { ascending: sort !== 'desc' })
      .range(offset, offset + limit);

    const { data, error } = await query;

    if (error) throw new Error(error.message);

    const hasMore = (data?.length || 0) > limit;
    const items = (data || []).slice(0, limit);

    const isPublicCacheable = !userId && isNovelPublic;
    const cacheHeader = isPublicCacheable
      ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
      : 'private, no-cache, no-store, must-revalidate';

    return new Response(JSON.stringify({
      items,
      hasMore,
      nextOffset: offset + items.length
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': cacheHeader
      }
    });
  } catch (err: unknown) {
    console.error('API /api/chapters GET Error:', err);
    return new Response(JSON.stringify({ error: 'Gagal memuat daftar bab' }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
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
    const rawContent = formData.get('content')?.toString()?.trim();
    const chapter_number = parseFloat(formData.get('chapter_number')?.toString() || '0');
    const volume = formData.get('volume')?.toString() || null;
    const redirect_url = formData.get('redirect_url')?.toString();

    if (!novel_id || !title || !rawContent) {
      return new Response(JSON.stringify({ error: 'Judul dan isi bab wajib diisi!' }), { status: 400 });
    }

    if (!Number.isFinite(chapter_number) || chapter_number < 0) {
      return new Response(JSON.stringify({ error: 'Nomor bab tidak valid.' }), { status: 400 });
    }

    const userRole = (auth.sessionClaims?.metadata as any)?.role;
    const hasAccess = await verifyAccess(auth.userId, userRole, novel_id);
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Anda tidak memiliki hak akses pada novel ini.' }), { status: 403 });
    }

    let status = formData.get('status')?.toString() || 'draft';
    if (status === 'pending') status = 'published';
    if (userRole !== 'admin') {
      status = 'draft';
    } else if (status !== 'draft' && status !== 'published') {
      return new Response(JSON.stringify({ error: "Status bab tidak valid (harus 'draft' atau 'published')." }), { status: 400 });
    }

    // Sanitasi HTML konten bab untuk mencegah Stored XSS
    const content = sanitizeChapterContent(rawContent);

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
      redirect: getSafeRedirectUrl(redirect_url, `/author/novel/${novel_id}`)
    }), { status: 200 });

  } catch (err: unknown) {
    console.error('API /api/chapters POST Error:', err);
    return new Response(JSON.stringify({ error: 'Gagal membuat bab baru' }), { status: 500 });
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
    const rawContent = formData.get('content')?.toString()?.trim();
    const chapter_number = parseFloat(formData.get('chapter_number')?.toString() || '0');
    const volume = formData.get('volume')?.toString() || null;
    const redirect_url = formData.get('redirect_url')?.toString();

    if (!chapter_id || !title || !rawContent) {
      return new Response(JSON.stringify({ error: 'ID, judul, dan isi bab wajib diisi!' }), { status: 400 });
    }

    if (!Number.isFinite(chapter_number) || chapter_number < 0) {
      return new Response(JSON.stringify({ error: 'Nomor bab tidak valid.' }), { status: 400 });
    }

    const { data: existingChapter, error: fetchErr } = await supabaseAdmin
      .from('chapters')
      .select('novel_id, status')
      .eq('id', chapter_id)
      .single();

    if (fetchErr || !existingChapter) {
      return new Response(JSON.stringify({ error: 'Bab tidak ditemukan.' }), { status: 404 });
    }

    const userRole = (auth.sessionClaims?.metadata as any)?.role;
    const hasAccess = await verifyAccess(auth.userId, userRole, existingChapter.novel_id);
    if (!hasAccess) {
      return new Response(JSON.stringify({ error: 'Anda tidak memiliki hak akses pada bab ini.' }), { status: 403 });
    }

    let status = formData.get('status')?.toString() || existingChapter.status || 'draft';
    if (status === 'pending') status = 'published';
    if (userRole !== 'admin') {
      status = existingChapter.status === 'published' && status === 'published' ? 'published' : 'draft';
    } else if (status !== 'draft' && status !== 'published') {
      return new Response(JSON.stringify({ error: "Status bab tidak valid (harus 'draft' atau 'published')." }), { status: 400 });
    }

    // Sanitasi HTML konten bab
    const content = sanitizeChapterContent(rawContent);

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
      redirect: getSafeRedirectUrl(redirect_url, `/author/novel/${existingChapter.novel_id}`)
    }), { status: 200 });

  } catch (err: unknown) {
    console.error('API /api/chapters PUT Error:', err);
    return new Response(JSON.stringify({ error: 'Gagal memperbarui bab' }), { status: 500 });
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

    const userRole = (auth.sessionClaims?.metadata as any)?.role;
    const hasAccess = await verifyAccess(auth.userId, userRole, existingChapter.novel_id);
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
    console.error('API /api/chapters DELETE Error:', err);
    return new Response(JSON.stringify({ error: 'Gagal menghapus bab' }), { status: 500 });
  }
};