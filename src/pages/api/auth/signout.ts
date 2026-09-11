import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ cookies, redirect }) => {
  // Hapus semua cookies sesi Clerk
  const sessionCookies = ['__session', '__client_uat', '__clerk_db_jwt', '__clerk_handshake'];
  
  sessionCookies.forEach((cookieName) => {
    cookies.delete(cookieName, { path: '/' });
  });

  return redirect('/', 302);
};

export const POST: APIRoute = async ({ cookies, redirect }) => {
  const sessionCookies = ['__session', '__client_uat', '__clerk_db_jwt', '__clerk_handshake'];
  
  sessionCookies.forEach((cookieName) => {
    cookies.delete(cookieName, { path: '/' });
  });

  return redirect('/', 302);
};
