import type { APIRoute } from 'astro';
import { supabase, supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const { novel_id, chapter_id } = (await request.json()) as { novel_id: string; chapter_id: string };

    if (!novel_id || !chapter_id) {
      return new Response(JSON.stringify({ error: 'novel_id and chapter_id are required' }), { status: 400 });
    }

    const { error } = await supabaseAdmin.from('reading_history').upsert(
      {
        user_id: auth.userId,
        novel_id,
        last_chapter_id: chapter_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id, novel_id' }
    );

    if (error) {
      console.error('Error saving reading history:', error.message);
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
