import type { APIRoute } from 'astro';
import { listCollections } from '../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ site, url }) => {
  const origin = site?.origin ?? url.origin;
  const collections = await listCollections({ limit: 500 });

  interface Entry {
    loc: string;
    priority: string;
    changefreq: string;
    lastmod?: string;
  }

  const urls: Entry[] = [
    { loc: '/', priority: '1.0', changefreq: 'daily' },
    { loc: '/collections', priority: '0.9', changefreq: 'daily' },
    { loc: '/search', priority: '0.4', changefreq: 'monthly' },
    ...collections.map((collection) => ({
      loc: `/collections/${collection.slug}`,
      priority: '0.8',
      changefreq: 'weekly',
      lastmod: collection.updated_at,
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url>
    <loc>${new URL(entry.loc, origin).toString()}</loc>${entry.lastmod ? `\n    <lastmod>${new Date(entry.lastmod).toISOString()}</lastmod>` : ''}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
