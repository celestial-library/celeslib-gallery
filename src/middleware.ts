import { clerkMiddleware } from '@clerk/astro/server';
import { env } from 'cloudflare:workers';

export const onRequest = clerkMiddleware(async (auth, context, next) => {
  // Inject env untuk supabase singleton
  if (context.locals?.runtime?.env) {
    (globalThis as any).__CF_ENV = context.locals.runtime.env;
  }

  const url = new URL(context.request.url);
  const isApi = url.pathname.startsWith('/api');

  // Proteksi Rate Limiting untuk mutasi API (Cloudflare Workers Rate Limit Binding)
  if (isApi && context.request.method !== 'GET') {
    const rateLimiter = (env as unknown as Env).RATE_LIMITER;
    if (rateLimiter) {
      const ip = context.clientAddress || context.request.headers.get('cf-connecting-ip') || 'unknown';
      const { success } = await rateLimiter.limit({ key: ip });
      if (!success) {
        return new Response(JSON.stringify({ error: 'Terlalu banyak request. Silakan coba lagi nanti.' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
  }

  const { userId } = auth();
  const isPrivatePath = url.pathname.startsWith('/admin') ||
                        url.pathname.startsWith('/author') ||
                        url.pathname.startsWith('/library');

  // Proteksi rute privat: jika belum login, tolak dan arahkan ke homepage
  if (isPrivatePath && !userId) {
    return context.redirect(new URL('/', context.request.url).toString());
  }

  const response = await next();

  const isNoCachePath = isPrivatePath ||
                        url.pathname.startsWith('/api') ||
                        !!userId;

  if (isNoCachePath) {
    response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
    return response;
  }

  // Halaman publik cerita: pasang Edge Caching (s-maxage=300, stale-while-revalidate=86400)
  const isPublicStory = url.pathname === '/' ||
                        url.pathname.startsWith('/series/') ||
                        url.pathname.startsWith('/read/') ||
                        url.pathname.startsWith('/search');

  if (isPublicStory && context.request.method === 'GET' && response.status === 200) {
    response.headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  }

  return response;
});