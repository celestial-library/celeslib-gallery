import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const GET: APIRoute = async ({ request, locals }) => {
  // Validate Admin User
  const auth = locals.auth();
  if (!auth || !auth.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const userRole = (auth.sessionClaims?.metadata as any)?.role;
  if (userRole !== 'admin') {
    return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const url = new URL(request.url);
  const rawQuery = url.searchParams.get('q') || '';
  const sanitizedQuery = rawQuery.replace(/[%_().,]/g, '').trim();

  if (!sanitizedQuery) {
    return new Response(JSON.stringify({ novels: [], users: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const searchTerm = `%${sanitizedQuery}%`;

  try {
    // Search novels (title)
    const { data: novels, error: novelsError } = await supabaseAdmin
      .from('novels')
      .select('id, title, slug, cover_url, status')
      .ilike('title', searchTerm)
      .limit(5);

    if (novelsError) throw novelsError;

    // Search users (username)
    const { data: users, error: usersError } = await supabaseAdmin
      .from('profiles')
      .select('id, username, avatar_url, role')
      .ilike('username', searchTerm)
      .limit(5);

    if (usersError) throw usersError;

    return new Response(JSON.stringify({
      novels: novels || [],
      users: users || []
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error: any) {
    console.error('Search error:', error);
    return new Response(JSON.stringify({ error: 'Gagal melakukan pencarian' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
