import type { APIRoute } from 'astro';
import { supabase, supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda belum login.' }), { status: 401 });
  }

  try {
    const formData = await request.formData();
    const novel_id = formData.get('novel_id')?.toString();
    const title = formData.get('title')?.toString();
    const content = formData.get('content')?.toString();
    const chapter_number = parseFloat(formData.get('chapter_number')?.toString() || '0');
    
    // LOGIKA PREMIUM DIHAPUS DARI SINI
    
    const status = formData.get('status')?.toString() || 'draft';

    if (!novel_id || !title || !content) {
      return new Response(JSON.stringify({ error: 'Judul dan isi bab wajib diisi!' }), { status: 400 });
    }

    // Eksekusi penyimpanan ke Supabase
    const { error } = await supabaseAdmin
      .from('chapters')
      .insert({
        novel_id,
        title,
        content,
        chapter_number,
        // is_premium dihapus
        status // 'published' atau 'draft'
      });

    if (error) throw new Error(error.message);

    // Sukses, beri sinyal ke frontend untuk kembali ke dashboard author
    return new Response(JSON.stringify({ 
      success: true, 
      redirect: '/author' 
    }), { status: 200 });

  } catch (err: any) {
    console.error('API /api/chapters Error:', err.message);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};