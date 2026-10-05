import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

export const GET: APIRoute = async ({ locals }) => {
  const auth = locals.auth();
  const userId = auth?.userId;

  if (!userId) {
    return new Response(JSON.stringify({ data: [] }), { status: 200 });
  }

  try {
    const { data: history } = await supabaseAdmin
      .from('reading_history')
      .select(`
        updated_at,
        novels ( title, slug, cover_url, banner_url ),
        chapters ( id, chapter_number, title )
      `)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(3);

    return new Response(JSON.stringify({ data: history || [] }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};
