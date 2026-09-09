import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request, locals }) => {
  // 1. Keamanan: Cek autentikasi user via Clerk
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Akses ditolak. Anda harus login.' }), { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file || !(file instanceof File)) {
      return new Response(JSON.stringify({ error: 'File gambar wajib disertakan' }), { status: 400 });
    }

    // 2. Validasi Tipe MIME
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedMimeTypes.includes(file.type)) {
      return new Response(JSON.stringify({ 
        error: 'Format file tidak didukung. Hanya JPG, PNG, WEBP, dan GIF yang diizinkan.' 
      }), { status: 400 });
    }

    // 3. Validasi Ukuran (Maks 5 MB)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return new Response(JSON.stringify({ error: 'Ukuran file melebihi batas maksimal 5 MB' }), { status: 400 });
    }

    // 4. Ekstraksi Ekstensi & Pembuatan Key Unik
    const extensionMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extensionMap[file.type] || 'jpg';
    const filename = `covers/${crypto.randomUUID()}.${ext}`;

    // 5. Akses Cloudflare R2 Binding
    const runtime = (locals as any).runtime;
    const bucket = runtime?.env?.ASSETS_BUCKET;

    if (!bucket) {
      console.warn('R2 ASSETS_BUCKET binding tidak ditemukan di runtime. (Mode preview/dev lokal tanpa wrangler binding).');
      // Jika di dev lokal belum ada binding R2, kembalikan mock/placeholder
      return new Response(JSON.stringify({
        success: true,
        url: `https://cdn.celeslib.cloud/${filename}`,
        warning: 'Uploaded in local simulated environment (no active R2 binding)',
      }), { status: 200 });
    }

    // 6. Simpan File ke R2
    const arrayBuffer = await file.arrayBuffer();
    await bucket.put(filename, arrayBuffer, {
      httpMetadata: {
        contentType: file.type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    const publicUrl = `https://cdn.celeslib.cloud/${filename}`;

    return new Response(JSON.stringify({
      success: true,
      url: publicUrl,
      filename,
    }), { status: 200 });

  } catch (err: any) {
    console.error('API /api/upload Error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Gagal mengupload file ke R2' }), { status: 500 });
  }
};
