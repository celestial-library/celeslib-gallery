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
        tags,
        status: 'pending' // WAJIB 'pending' agar melewati meja admin dulu
      })
      .select()
      .single();

    if (error) {
      // Jika slug bentrok (judul sama persis dengan novel lain), lemparkan error
      if (error.code === '23505') throw new Error('Judul novel ini sudah dipakai, gunakan judul lain.');
      throw new Error(error.message);
    }

    // 5. Berikan sinyal sukses ke frontend Jusuf
    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Novel berhasil diajukan untuk review!',
      redirect: '/author' 
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('API /api/novels Error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};