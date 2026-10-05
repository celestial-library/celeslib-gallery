import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
import DOMPurify from 'isomorphic-dompurify';

/**
 * /api/comments — Unified comment API endpoint
 *
 * POST: Create comment/reply, delete comment, toggle like
 * All actions require Clerk authentication via locals.auth()
 *
 * Request body (JSON):
 *   action: 'add_comment' | 'delete_comment' | 'toggle_like'
 *
 * For 'add_comment':
 *   content: string (required)
 *   novel_id?: string (for series-level comments)
 *   chapter_id?: string (for chapter-level comments)
 *   parent_id?: string (for replies)
 *
 * For 'delete_comment':
 *   comment_id: string
 *
 * For 'toggle_like':
 *   comment_id: string
 */
export const POST: APIRoute = async ({ request, locals }) => {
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

    if (action === 'add_comment') {
      const content = body.content as string | undefined;
      const novel_id = body.novel_id as string | undefined;
      const chapter_id = body.chapter_id as string | undefined;
      const parent_id = body.parent_id as string | undefined;
      const rawContent = typeof content === 'string' ? content.trim() : '';
      const trimmed = DOMPurify.sanitize(rawContent, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });

      if (!trimmed) {
        return new Response(JSON.stringify({ error: 'Content is required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Rate limit: 1 comment per 60 seconds
      const { data: lastComment } = await supabaseAdmin
        .from('comments')
        .select('created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastComment) {
        const elapsed = Date.now() - new Date(lastComment.created_at).getTime();
        if (elapsed < 60_000) {
          return new Response(
            JSON.stringify({ error: 'Tunggu 1 menit sebelum berkomentar lagi.' }),
            { status: 429, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }

      const { error } = await supabaseAdmin.from('comments').insert({
        user_id: auth.userId,
        content: trimmed,
        novel_id: novel_id || null,
        chapter_id: chapter_id || null,
        parent_id: parent_id || null,
      });

      if (error) {
        console.error('Comment insert error:', error.message);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete_comment') {
      const comment_id = body.comment_id as string | undefined;
      if (!comment_id) {
        return new Response(JSON.stringify({ error: 'comment_id is required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Only allow deleting own comments (user_id check)
      const { error } = await supabaseAdmin
        .from('comments')
        .delete()
        .eq('id', comment_id)
        .eq('user_id', auth.userId);

      if (error) {
        console.error('Comment delete error:', error.message);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (action === 'toggle_like') {
      const comment_id = body.comment_id as string | undefined;
      if (!comment_id) {
        return new Response(JSON.stringify({ error: 'comment_id is required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const { data: existingLike } = await supabaseAdmin
        .from('comment_likes')
        .select('id')
        .eq('comment_id', comment_id)
        .eq('user_id', auth.userId)
        .maybeSingle();

      if (existingLike) {
        await supabaseAdmin.from('comment_likes').delete().eq('id', existingLike.id);
      } else {
        await supabaseAdmin.from('comment_likes').insert({
          comment_id,
          user_id: auth.userId,
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    console.error('Comments API error:', message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
