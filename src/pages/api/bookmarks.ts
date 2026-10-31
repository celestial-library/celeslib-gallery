import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

/**
 * /api/bookmarks — Bookmark toggle & query API endpoint
 *
 * GET: Check if logged-in user has bookmarked a novel (?novel_id=...)
 * POST: Add or remove a novel from user's library
 * Requires Clerk authentication via locals.auth()
 */
export const GET: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth();
  const userId = auth?.userId;
  const url = new URL(request.url);
  const novel_id = url.searchParams.get('novel_id');

  if (!userId || !novel_id) {
    return new Response(JSON.stringify({ isBookmarked: false }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache',
      },
    });
  }

  try {
    const { data } = await supabaseAdmin
      .from('user_library')
      .select('id')
      .eq('user_id', userId)
      .eq('novel_id', novel_id)
      .maybeSingle();

    return new Response(JSON.stringify({ isBookmarked: !!data }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('Bookmarks GET error:', message);
    return new Response(JSON.stringify({ isBookmarked: false, error: message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache',
      },
    });
  }
};

export const POST: APIRoute = async (context) => {
  const { request, locals } = context;
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const rawBody = await request.json();
    if (!rawBody || typeof rawBody !== 'object') {
      throw new Error("Invalid request body");
    }
    const body = rawBody as Record<string, unknown>;
    const action = body.action as string | undefined;
    const novel_id = body.novel_id as string | undefined;

    if (!novel_id) {
      return new Response(JSON.stringify({ error: 'novel_id is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (action === 'add_bookmark') {
      let { error } = await supabaseAdmin
        .from('user_library')
        .insert({ user_id: auth.userId, novel_id });

      if (error && error.code === '23503') {
        // Fallback: minimal profile creation if profile row not synced yet
        await supabaseAdmin.from('profiles').upsert({
          id: auth.userId,
          username: `reader_${auth.userId.slice(-6)}`,
        }, { onConflict: 'id' });

        const retry = await supabaseAdmin
          .from('user_library')
          .insert({ user_id: auth.userId, novel_id });
        error = retry.error;
      }

      if (error) {
        // Ignore duplicate key (already bookmarked)
        if (error.code !== '23505') {
          console.error('Bookmark insert error:', error.message);
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      return new Response(JSON.stringify({ success: true, bookmarked: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (action === 'remove_bookmark') {
      const { error } = await supabaseAdmin
        .from('user_library')
        .delete()
        .eq('user_id', auth.userId)
        .eq('novel_id', novel_id);

      if (error) {
        console.error('Bookmark delete error:', error.message);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true, bookmarked: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action. Use add_bookmark or remove_bookmark.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('Bookmarks API error:', message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
