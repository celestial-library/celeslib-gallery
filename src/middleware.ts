import { clerkMiddleware } from '@clerk/astro/server';
// @ts-ignore - provided by the Cloudflare adapter at runtime
import { env } from 'cloudflare:workers';
import { clerkEnabled, clerkFrontendApi, getSessionUser, localMode } from './lib/session';

const PRIVATE_PREFIXES = ['/admin', '/library'];

const clerkHandler = clerkMiddleware(async (auth, context, next) => {
  const { pathname } = new URL(context.request.url);
  const session = await (auth as unknown as () => Promise<{ userId?: string | null }>)();

  if (PRIVATE_PREFIXES.some((p) => pathname.startsWith(p)) && !session.userId) {
    return context.redirect(`/?login=1&next=${encodeURIComponent(pathname)}`);
  }
  return next();
});

function isPrivate(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((p) => pathname.startsWith(p));
}

export const onRequest = async (context: any, next: any) => {
  const { pathname } = new URL(context.request.url);
  const isMutation = context.request.method !== 'GET' && context.request.method !== 'HEAD';

  // `/sign-in` is a redirect, not a page: hosted Clerk when configured, the local
  // demo login modal otherwise. Only same-origin paths are honoured in `?next=`.
  if (pathname === '/sign-in') {
    const requested = context.url.searchParams.get('next') || '/';
    const nextPath = requested.startsWith('/') ? requested : '/';
    const host = localMode() ? null : clerkFrontendApi();
    const origin = context.site?.origin ?? context.url.origin;
    const target = host
      ? `https://${host}/sign-in?redirect_url=${encodeURIComponent(new URL(nextPath, origin).toString())}`
      : `/?login=1&next=${encodeURIComponent(nextPath)}`;
    return context.redirect(target, 302);
  }

  // Rate limit every mutation. Fail closed outside local development.
  if (isMutation) {
    const rateLimiter = (env as any)?.RATE_LIMITER;
    if (!rateLimiter) {
      if (!import.meta.env.DEV) {
        return new Response(JSON.stringify({ error: 'Security Error: Rate Limiter binding unavailable' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    } else {
      try {
        const { success } = await rateLimiter.limit({ key: context.clientAddress || 'unknown' });
        if (!success) {
          return new Response(JSON.stringify({ error: 'Terlalu banyak request. Silakan coba lagi nanti.' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      } catch (err) {
        console.error('Rate Limiter Error:', err);
        return new Response(JSON.stringify({ error: 'Internal Server Error pada Rate Limiter. Request diblokir.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
  }

  if (clerkEnabled()) {
    return clerkHandler(context, next);
  }

  // Local mode: identity comes from the dev session cookie.
  context.locals.user = await getSessionUser(context);

  if (pathname.startsWith('/admin') && context.locals.user?.role !== 'admin') {
    return context.redirect(context.locals.user ? '/' : '/?login=1&next=/admin');
  }
  if (pathname.startsWith('/library') && !context.locals.user) {
    return context.redirect(`/?login=1&next=${encodeURIComponent(pathname)}`);
  }

  const response = await next();
  if (isPrivate(pathname) || pathname.startsWith('/api')) {
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
    }
  }
  return response;
};
