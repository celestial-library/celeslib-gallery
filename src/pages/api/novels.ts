import type { APIRoute } from 'astro';
import { supabase, supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request, locals }) => {
  // 1. Lapis Keamanan: Cek Auth Clerk
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Anda harus login' }), { status: 401 });
  }

  try {
    // 2. Tangkap data dari form buatan Jusuf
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
        author_id: auth.userId, // Menggunakan Clerk ID (TEXT) yang sudah kita perbaiki
        title,
        slug,
        description,
        cover_url,
        banner_url,
        author_name_override,
        status: 'ongoing' // Bypass admin approval
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Judul novel ini sudah dipakai, gunakan judul lain.');
      throw new Error(error.message);
    }

    if (tags.length > 0) {
      await supabaseAdmin.rpc('set_novel_tags', { p_novel_id: data.id, p_tags: tags });
    }

    // 5. Berikan sinyal sukses ke frontend Jusuf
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
    const novel_id = formData.get('novel_id')?.toString();
    const title = formData.get('title')?.toString();
    const description = formData.get('description')?.toString();
    const status = formData.get('status')?.toString();
    const author_name_override = formData.get('author_name_override')?.toString() || null;
    
    const tagsString = formData.get('tags')?.toString() || '';
    const tags = tagsString.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);

    if (!novel_id || !title) {
      return new Response(JSON.stringify({ error: 'ID Novel dan Judul wajib diisi!' }), { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('novels')
      .update({
        title,
        description,
        status,
        author_name_override,
        updated_at: new Date().toISOString()
      })
      .eq('id', novel_id);

    if (error) {
      if (error.code === '23505') throw new Error('Judul novel ini sudah dipakai, gunakan judul lain.');
      throw new Error(error.message);
    }

    if (tags.length > 0) {
      await supabaseAdmin.rpc('set_novel_tags', { p_novel_id: novel_id, p_tags: tags });
    } else {
      await supabaseAdmin.rpc('set_novel_tags', { p_novel_id: novel_id, p_tags: [] });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Novel berhasil diupdate!',
      redirect: '/admin/novels' 
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/novels PUT Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};