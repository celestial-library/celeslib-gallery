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

    // Access control: Folder covers, banners, illustrations hanya untuk role admin atau author
    const userRole = (auth.sessionClaims?.metadata as { role?: string })?.role;
    if (['covers', 'banners', 'illustrations'].includes(folder)) {
      if (userRole !== 'admin' && userRole !== 'author') {
        return new Response(JSON.stringify({ 
          error: 'Akses ditolak. Hanya Admin dan Author yang diizinkan mengunggah ke folder ini.' 
        }), { status: 403 });
      }
    }

    // 5. Validasi Magic Bytes
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const isJpeg = bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    const isPng = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
    const isGif = bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
    const isWebp = bytes.length >= 12 &&
                   bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
                   bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

    let validMagicBytes = false;
    if (file.type === 'image/jpeg' && isJpeg) validMagicBytes = true;
    if (file.type === 'image/png' && isPng) validMagicBytes = true;
    if (file.type === 'image/gif' && isGif) validMagicBytes = true;
    if (file.type === 'image/webp' && isWebp) validMagicBytes = true;

    if (!validMagicBytes) {
      return new Response(JSON.stringify({ 
        error: 'Validasi integritas file gagal (magic bytes tidak sesuai dengan tipe file).' 
      }), { status: 400 });
    }

    const extensionMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extensionMap[file.type] || 'jpg';
    const filename = `${folder}/${crypto.randomUUID()}.${ext}`;

    // 6. Akses Cloudflare R2 Binding via locals atau env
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

    // 7. Simpan File ke R2
    await bucket.put(filename, arrayBuffer, {
      httpMetadata: {
        contentType: file.type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    // Public base URL is deployment-specific: set PUBLIC_CDN_URL (e.g. your R2
    // custom domain). When unset we return a relative path so nothing points at
    // a hardcoded production host.
    let cdnBase = '';
    try {
      cdnBase = (env as any)?.PUBLIC_CDN_URL || (locals as any).runtime?.env?.PUBLIC_CDN_URL || '';
    } catch {
      cdnBase = '';
    }
    if (!cdnBase) cdnBase = import.meta.env.PUBLIC_CDN_URL || '';
    cdnBase = String(cdnBase).replace(/\/+$/, '');

    const publicUrl = cdnBase ? `${cdnBase}/${filename}` : `/uploads/${filename}`;

    return new Response(JSON.stringify({
      success: true,
      url: publicUrl,
      filename,
      cdnConfigured: Boolean(cdnBase),
    }), { status: 200 });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('API /api/upload Error:', message);
    return new Response(JSON.stringify({ error: message || 'Gagal mengupload file ke R2' }), { status: 500 });
  }
};
