import { clerkMiddleware } from '@clerk/astro/server';
// @ts-ignore
import { env } from 'cloudflare:workers';

const clerkHandler = clerkMiddleware(async (auth, context, next) => {
  const url = new URL(context.request.url);
  const { userId } = auth();
  
  const isPrivatePath = url.pathname.startsWith('/admin') ||
                        url.pathname.startsWith('/author') ||
                        url.pathname.startsWith('/library');

  // Proteksi rute privat: jika belum login, tolak dan arahkan ke homepage
  if (isPrivatePath && !userId) {
    return context.redirect(new URL('/', context.request.url).toString());
  }

  const response = await next();

  const isChaptersGet = url.pathname === '/api/chapters' && context.request.method === 'GET';
  const isNoCachePath = isPrivatePath ||
                        (url.pathname.startsWith('/api') && !isChaptersGet) ||
                        url.pathname.startsWith('/auth-callback');

  if (isNoCachePath) {
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
    }
    return response;
  }

  return response;
});

export const onRequest = async (context: any, next: any) => {
  const url = new URL(context.request.url);
  const isAdminSearchApi = url.pathname === '/api/admin/search';

  // 1. BYPASS CLERK MIDDLEWARE ENTIRELY UNTUK WEBHOOK AGAR TIDAK DIBLOKIR CSRF (Cross-site POST form submissions are forbidden)
  if (url.pathname.startsWith('/api/webhooks/')) {
    return next();
  }

  // 2. Proteksi Rate Limiting untuk mutasi API & form submissions (Cloudflare Workers Rate Limit Binding)
  if (context.request.method !== 'GET' || isAdminSearchApi) {
    const rateLimiter = (env as any)?.RATE_LIMITER;
    if (!rateLimiter) {
      if (import.meta.env.DEV) {
        console.warn("RATE_LIMITER binding absent in local dev, skipping.");
      } else {
        return new Response(
          JSON.stringify({ error: "Security Error: Rate Limiter binding unavailable" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
    } else {
      const ip = context.clientAddress || 'unknown';
      try {
        const { success } = await rateLimiter.limit({ key: ip });
        if (!success) {
          return new Response(
            JSON.stringify({ error: "Terlalu banyak request. Silakan coba lagi nanti." }),
            {
              status: 429,
              headers: { "Content-Type": "application/json" }
            }
          );
        }
      } catch (err) {
        console.error("Rate Limiter Error:", err);
        return new Response(
          JSON.stringify({ error: "Internal Server Error pada Rate Limiter. Request diblokir." }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
    }
  }

  // 3. Jalankan Clerk Middleware untuk rute lainnya
  return clerkHandler(context, next);
};