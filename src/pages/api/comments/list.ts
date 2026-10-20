import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const novelId = url.searchParams.get('novel_id');
  const chapterId = url.searchParams.get('chapter_id');

  if (!novelId && !chapterId) {
    return new Response(JSON.stringify({ error: 'novel_id or chapter_id is required' }), { 
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    let query = supabaseAdmin
      .from('comments')
      .select('*, profiles(username, avatar_url), comment_likes(user_id)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (chapterId) {
      query = query.eq('chapter_id', chapterId);
    } else if (novelId) {
      query = query.eq('novel_id', novelId).is('chapter_id', null);
    }

    const { data, error } = await query;

    if (error) throw error;

    return new Response(JSON.stringify({ data: data || [] }), {
      status: 200,
      headers: { 
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
