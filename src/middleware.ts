import { clerkMiddleware } from '@clerk/astro/server';

export const onRequest = clerkMiddleware(async (auth, context, next) => {
  const response = await next();
  const { userId } = auth();
  const url = new URL(context.request.url);

  // Jangan pernah cache rute admin, author, library, api, atau user yang sedang login
  const isPrivatePath = url.pathname.startsWith('/admin') ||
                        url.pathname.startsWith('/author') ||
                        url.pathname.startsWith('/library') ||
                        url.pathname.startsWith('/api');

  if (isPrivatePath || userId) {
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