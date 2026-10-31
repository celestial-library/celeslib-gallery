import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  // Cegah CSRF signout via <img src="/api/auth/signout"> atau cross-site request
  const secFetchSite = request.headers.get('sec-fetch-site');
  const secFetchMode = request.headers.get('sec-fetch-mode');

  if (secFetchMode === 'no-cors' || (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none')) {
    return new Response('Akses ditolak: CSRF Signout diblokir.', { status: 403 });
  }

  const sessionCookies = ['__session', '__client_uat', '__clerk_db_jwt', '__clerk_handshake'];
  sessionCookies.forEach((cookieName) => {
    cookies.delete(cookieName, { path: '/' });
  });

  return redirect('/', 302);
};

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return new Response('Cross-site signout forbidden', { status: 403 });
      }
    } catch {
      return new Response('Invalid origin', { status: 400 });
    }
  }

  const sessionCookies = ['__session', '__client_uat', '__clerk_db_jwt', '__clerk_handshake'];
  sessionCookies.forEach((cookieName) => {
    cookies.delete(cookieName, { path: '/' });
  });

  return redirect('/', 302);
};
