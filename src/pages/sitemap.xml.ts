import type { APIRoute } from 'astro';
import { supabase } from '../lib/supabase';

export const GET: APIRoute = async () => {
  try {
    // Ambil data novel yang rilis (bukan pending/rejected) dan bab published secara paralel via client publik (anon)
    const [novelsResult, chaptersResult] = await Promise.all([
      supabase
        .from('novels')
        .select('id, slug, updated_at')
        .neq('status', 'pending')
        .neq('status', 'rejected'),
      supabase
        .from('chapters')
        .select('id, novel_id, created_at')
        .eq('status', 'published')
    ]);

    if (novelsResult.error) {
      throw novelsResult.error;
    }
    if (chaptersResult.error) {
      throw chaptersResult.error;
    }

    const novels = novelsResult.data || [];
    const validNovelIds = new Set(novels.map((n) => n.id));
    const chapters = (chaptersResult.data || []).filter((ch) => validNovelIds.has(ch.novel_id));

    const siteUrl = 'https://novel.celeslib.cloud';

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
    for (const novel of novels) {
      xml += `  <url>
    <loc>${siteUrl}/series/${novel.slug}</loc>
    ${novel.updated_at ? `<lastmod>${new Date(novel.updated_at).toISOString()}</lastmod>` : ''}
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>\n`;
    }

    // Looping Chapters (hanya dari novel rilis, gunakan created_at)
    for (const chapter of chapters) {
      xml += `  <url>
    <loc>${siteUrl}/read/${chapter.id}</loc>
    ${chapter.created_at ? `<lastmod>${new Date(chapter.created_at).toISOString()}</lastmod>` : ''}
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>\n`;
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
