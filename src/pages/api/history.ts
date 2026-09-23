import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const rawBody = await request.json();
    if (!rawBody || typeof rawBody !== 'object') {
      throw new Error("Invalid request body");
    }
    const body = rawBody as Record<string, unknown>;
    const novel_id = body.novel_id as string | undefined;
    const chapter_id = body.chapter_id as string | undefined;
    const last_paragraph_id = body.last_paragraph_id as string | undefined;

    if (!novel_id || !chapter_id) {
      return new Response(JSON.stringify({ error: 'novel_id and chapter_id are required' }), { status: 400 });
    }

    const { error } = await supabaseAdmin.from('reading_history').upsert(
      {
        user_id: auth.userId,
        novel_id,
        last_chapter_id: chapter_id,
        last_paragraph_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id, novel_id' }
    );

    if (error) {
      console.error('Error saving reading history:', error.message);
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};
