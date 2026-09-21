import type { APIRoute } from 'astro';
import { supabase } from '../../../lib/supabase';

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
    let query = supabase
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

    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
