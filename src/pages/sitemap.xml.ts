import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../lib/supabase';

export const GET: APIRoute = async () => {
  try {
    // Ambil data slug dari novels yang berstatus 'published' (karena 'pending'/'rejected' harusnya difilter RLS atau di kueri manual)
    // Walaupun ini supabaseAdmin (bypass RLS), jadi kita harus filter status="published" jika ada status.
    // Berdasarkan info sebelumnya, ada status "published", "pending", "rejected".
    const { data: novels } = await supabaseAdmin
      .from('novels')
      .select('slug, updated_at')
      .eq('status', 'published');

    // Ambil data bab yang statusnya 'published'
    const { data: chapters } = await supabaseAdmin
      .from('chapters')
      .select('id, updated_at')
      .eq('status', 'published');

    const siteUrl = 'https://celeslib.cloud';

    // Buat XML
    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <!-- Halaman Statis -->
  <url>
    <loc>${siteUrl}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${siteUrl}/search</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
`;

    // Looping Novels
    if (novels) {
      for (const novel of novels) {
        xml += `  <url>
    <loc>${siteUrl}/series/${novel.slug}</loc>
    ${novel.updated_at ? `<lastmod>${new Date(novel.updated_at).toISOString()}</lastmod>` : ''}
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>\n`;
      }
    }

    // Looping Chapters
    if (chapters) {
      for (const chapter of chapters) {
        xml += `  <url>
    <loc>${siteUrl}/read/${chapter.id}</loc>
    ${chapter.updated_at ? `<lastmod>${new Date(chapter.updated_at).toISOString()}</lastmod>` : ''}
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>\n`;
      }
    }

    xml += `</urlset>`;

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, max-age=3600, s-maxage=14400, stale-while-revalidate=86400'
      },
    });
  } catch (error) {
    console.error('Error generating sitemap:', error);
    return new Response('Error generating sitemap', { status: 500 });
  }
};
