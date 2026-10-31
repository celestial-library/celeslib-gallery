import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

function isValidMediaUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed === '') return true;
  return (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('https://')
  );
}

const ALLOWED_STATUSES = ['ongoing', 'completed', 'hiatus', 'dropped', 'pending', 'rejected'] as const;

export const POST: APIRoute = async ({ request, locals }) => {
  // 1. Lapis Keamanan: Cek Auth Clerk
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Anda harus login' }), { status: 401 });
  }

  const userRole = (auth.sessionClaims?.metadata as any)?.role || 'reader';
  if (userRole !== 'admin') {
    return new Response(JSON.stringify({ error: 'Hanya admin yang dapat membuat novel.' }), { status: 403 });
  }

  try {
    // 2. Tangkap data dari form
    const formData = await request.formData();
    const title = formData.get('title')?.toString();
    const description = formData.get('description')?.toString() || '';
    const cover_url = formData.get('cover_url')?.toString() || '';
    const banner_url = formData.get('banner_url')?.toString() || null;
    const author_name_override = formData.get('author_name_override')?.toString() || null;
    
    // Tag biasanya dipisah koma (misal: "Action, Fantasy, Romance")
    const tagsString = formData.get('tags')?.toString() || '';
    const tags = tagsString.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);

    // Validasi mutlak
    if (!title) {
      return new Response(JSON.stringify({ error: 'Judul novel wajib diisi!' }), { status: 400 });
    }

    if (!isValidMediaUrl(cover_url) || !isValidMediaUrl(banner_url)) {
      return new Response(JSON.stringify({ error: 'URL cover atau banner tidak valid (harus path relatif / atau https://)' }), { status: 400 });
    }

    // 3. Auto-Generate URL Slug (Misal: "Novel Keren" -> "novel-keren")
    const rawSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-') // Ganti karakter aneh dengan strip
      .replace(/(^-|-$)+/g, '');   // Hapus strip di awal/akhir
    const slug = rawSlug || `novel-${Date.now()}`;

    // 4. Injeksi Data ke Supabase
    const { data, error } = await supabaseAdmin
      .from('novels')
      .insert({
        author_id: auth.userId,
        title,
        slug,
        description,
        cover_url,
        banner_url,
        author_name_override,
        status: 'ongoing',
        views: Math.floor(Math.random() * (3000 - 1000 + 1)) + 1000
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Judul novel ini sudah dipakai, gunakan judul lain.');
      throw new Error(error.message);
    }

    if (tags.length > 0) {
      const { error: tagError } = await supabaseAdmin.rpc('set_novel_tags', { p_novel_id: data.id, p_tags: tags });
      if (tagError) {
        throw new Error('Gagal menyimpan tag novel');
      }
    }

    // 5. Berikan sinyal sukses ke frontend
    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Novel berhasil diajukan untuk review!',
      redirect: '/admin/novels' 
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/novels Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Anda harus login' }), { status: 401 });
  }

  try {


    const formData = await request.formData();
    const novelId = (formData.get('novel_id') || formData.get('novelId'))?.toString();
    const title = formData.get('title')?.toString();
    const description = formData.get('description')?.toString() || '';
    const cover_url = formData.get('cover_url')?.toString() || '';
    const banner_url = formData.get('banner_url')?.toString() || null;
    const author_name_override = formData.get('author_name_override')?.toString() || null;
    const status = formData.get('status')?.toString() || 'ongoing';
    
    const tagsString = formData.get('tags')?.toString() || '';
    const tags = tagsString.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);

    if (!novelId) {
      return new Response(JSON.stringify({ error: 'ID novel tidak valid' }), { status: 400 });
    }

    if (!title) {
      return new Response(JSON.stringify({ error: 'Judul novel wajib diisi!' }), { status: 400 });
    }

    if (!isValidMediaUrl(cover_url) || !isValidMediaUrl(banner_url)) {
      return new Response(JSON.stringify({ error: 'URL cover atau banner tidak valid (harus path relatif / atau https://)' }), { status: 400 });
    }

    const userRole = (auth.sessionClaims?.metadata as any)?.role;
    const { data: existingNovel } = await supabaseAdmin.from('novels').select('id, author_id').eq('id', novelId).single();

    if (!existingNovel) {
      return new Response(JSON.stringify({ error: 'Novel tidak ditemukan' }), { status: 404 });
    }

    if (userRole !== 'admin' && existingNovel.author_id !== auth.userId) {
      return new Response(JSON.stringify({ error: 'Akses ditolak' }), { status: 403 });
    }

    const updatePayload: any = {
      title,
      description,
      cover_url,
      banner_url,
      author_name_override,
      updated_at: new Date().toISOString()
    };
    
    // Hanya admin yang boleh mengupdate status secara bebas
    if (userRole === 'admin') {
      if (!ALLOWED_STATUSES.includes(status as any)) {
        return new Response(JSON.stringify({ error: 'Status novel tidak valid' }), { status: 400 });
      }
      updatePayload.status = status;
    }

    const { error: updateError } = await supabaseAdmin
      .from('novels')
      .update(updatePayload)
      .eq('id', novelId);

    if (updateError) {
      if (updateError.code === '23505') throw new Error('Judul novel ini sudah dipakai, gunakan judul lain.');
      throw new Error(updateError.message);
    }

    const { error: tagError } = await supabaseAdmin.rpc('set_novel_tags', {
      p_novel_id: novelId,
      p_tags: tags.length > 0 ? tags : []
    });
    if (tagError) {
      throw new Error('Gagal menyimpan tag novel');
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'Novel berhasil diperbarui!',
      redirect: '/admin/novels'
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/novels PUT Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};