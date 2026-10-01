import { clerkMiddleware } from '@clerk/astro/server';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const onRequest = clerkMiddleware(async (auth, context, next) => {
  const url = new URL(context.request.url);
  const isApi = url.pathname.startsWith('/api');
  const isAdminSearchApi = url.pathname === '/api/admin/search';

  // Proteksi Rate Limiting untuk mutasi API (Cloudflare Workers Rate Limit Binding)
  if (isApi && (context.request.method !== 'GET' || isAdminSearchApi)) {
    const rateLimiter = (env as any)?.RATE_LIMITER;
    if (rateLimiter) {
      const ip = context.clientAddress || context.request.headers.get('cf-connecting-ip') || 'unknown';
      try {
        const { success } = await rateLimiter.limit({ key: ip });
        if (!success) {
          return new Response(JSON.stringify({ error: 'Terlalu banyak request. Silakan coba lagi nanti.' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      } catch (err) {
        console.error('Rate Limiter Error:', err);
        return new Response(JSON.stringify({ error: 'Internal Server Error pada Rate Limiter. Request diblokir.' }), {
          status: 500,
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

  return response;
});