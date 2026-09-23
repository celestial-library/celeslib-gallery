import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const GET: APIRoute = async ({ request, locals }) => {
  try {
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify({ hasVoted: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(request.url);
    const chapter_id = url.searchParams.get('chapter_id');

    if (!chapter_id) {
      return new Response(JSON.stringify({ error: 'chapter_id is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { data: vote } = await supabaseAdmin
      .from('novel_votes')
      .select('id')
      .eq('user_id', userId)
      .eq('chapter_id', chapter_id)
      .limit(1)
      .maybeSingle();

    return new Response(JSON.stringify({ hasVoted: !!vote }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Vote Status API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
