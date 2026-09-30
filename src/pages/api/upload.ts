import type { APIRoute } from 'astro';
// @ts-ignore
import { env } from 'cloudflare:workers';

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

    // 4. Ekstraksi Ekstensi & Tipe Aset (Folder Routing)
    const rawType = (formData.get('type')?.toString() || new URL(request.url).searchParams.get('type') || 'cover').toLowerCase();
    const validFolders: Record<string, string> = {
      cover: 'covers',
      banner: 'banners',
      illustration: 'illustrations',
      avatar: 'avatars',
    };
    const folder = validFolders[rawType] || 'covers';

    const extensionMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extensionMap[file.type] || 'jpg';
    const filename = `${folder}/${crypto.randomUUID()}.${ext}`;

    // 5. Akses Cloudflare R2 Binding via locals atau env
    let bucket: any;
    try {
      bucket = (typeof env !== 'undefined' && (env as any)?.ASSETS_BUCKET) || (locals as any).runtime?.env?.ASSETS_BUCKET;
    } catch {
      bucket = undefined;
    }

    if (!bucket) {
      console.warn(`R2 ASSETS_BUCKET binding tidak aktif (local dev). Menyimpan file ke public/uploads/${folder}/ secara lokal.`);
      try {
        const fs = await import('node:fs/promises');
        const path = await import('node:path');
        const cwdFunc = (globalThis as any).process?.cwd;
        const cwd = cwdFunc ? cwdFunc() : '';
        const uploadDir = path.join(cwd, 'public', 'uploads', folder);
        await fs.mkdir(uploadDir, { recursive: true });
        const localFileName = `${crypto.randomUUID()}.${ext}`;
        const filePath = path.join(uploadDir, localFileName);
        const arrayBuffer = await file.arrayBuffer();
        await fs.writeFile(filePath, Buffer.from(arrayBuffer));

        return new Response(JSON.stringify({
          success: true,
          url: `/uploads/${folder}/${localFileName}`,
          filename: `${folder}/${localFileName}`,
          isLocal: true,
        }), { status: 200 });
      } catch (localErr: unknown) {
        const message = localErr instanceof Error ? localErr.message : String(localErr);
        console.error('Gagal menyimpan file secara lokal:', message);
        return new Response(JSON.stringify({ error: 'R2 binding tidak aktif dan gagal menyimpan file lokal' }), { status: 500 });
      }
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

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('API /api/upload Error:', message);
    return new Response(JSON.stringify({ error: message || 'Gagal mengupload file ke R2' }), { status: 500 });
  }
};
