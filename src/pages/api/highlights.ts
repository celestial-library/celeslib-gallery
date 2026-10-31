import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
import { isUserPremium } from '../../lib/auth';

export const GET: APIRoute = async ({ request, locals }) => {
  try {
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    const url = new URL(request.url);
    const chapter_id = url.searchParams.get('chapter_id');

    if (!chapter_id) {
      return new Response(JSON.stringify({ error: 'chapter_id is required' }), { status: 400 });
    }

    const { data: highlights, error } = await supabaseAdmin
      .from('chapter_highlights')
      .select('paragraph_id, start_offset, end_offset, color')
      .eq('user_id', userId)
      .eq('chapter_id', chapter_id);

    if (error) throw error;

    return new Response(JSON.stringify(highlights || []), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Highlights GET API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    // Verifikasi premium
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('is_premium, premium_until')
      .eq('id', userId)
      .single();

    if (!isUserPremium(profile)) {
      return new Response(JSON.stringify({ error: 'Fitur ini khusus Premium' }), { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
    }

    const { chapter_id, paragraph_id, start_offset, end_offset, color, text_content } = body;

    const ALLOWED_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple', 'red'];
    if (
      !chapter_id ||
      !paragraph_id ||
      typeof color !== 'string' ||
      !ALLOWED_COLORS.includes(color) ||
      typeof start_offset !== 'number' ||
      typeof end_offset !== 'number' ||
      start_offset < 0 ||
      end_offset <= start_offset ||
      typeof text_content !== 'string' ||
      text_content.length > 2000
    ) {
      return new Response(JSON.stringify({ error: 'Invalid or missing fields' }), { status: 400 });
    }

    const { error: insertError } = await supabaseAdmin
      .from('chapter_highlights')
      .insert([{
        user_id: userId,
        chapter_id,
        paragraph_id,
        start_offset,
        end_offset,
        color,
        text_content
      }]);

    if (insertError) throw insertError;

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Highlights POST API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};
