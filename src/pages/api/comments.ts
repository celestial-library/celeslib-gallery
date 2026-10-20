import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
import DOMPurify from 'isomorphic-dompurify';
import { clerkClient } from '@clerk/astro/server';

/**
 * /api/comments — Unified comment API endpoint
 *
 * POST: Create comment/reply, delete comment, toggle like
 * All actions require Clerk authentication via locals.auth()
 */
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

    // Pastikan user ada di tabel profiles untuk memenuhi foreign key constraint
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('id', auth.userId)
      .maybeSingle();

    if (!profile) {
      let username = 'Reader';
      let avatarUrl: string | null = null;
      try {
        const user = await clerkClient(context).users.getUser(auth.userId);
        username = user.username || user.firstName || 'Reader';
        avatarUrl = user.imageUrl || null;
      } catch {}
      await supabaseAdmin.from('profiles').upsert({
        id: auth.userId,
        username,
        avatar_url: avatarUrl,
      }, { onConflict: 'id' });
    }

    if (action === 'add_comment') {
      const content = body.content as string | undefined;
      const rawNovelId = (body.novel_id as string | undefined)?.trim();
      const rawChapterId = (body.chapter_id as string | undefined)?.trim();
      const rawParentId = (body.parent_id as string | undefined)?.trim();
      
      const novel_id = rawNovelId || null;
      const chapter_id = rawChapterId || null;
      const parent_id = rawParentId || null;

      const rawContent = typeof content === 'string' ? content.trim() : '';
      const trimmed = DOMPurify.sanitize(rawContent, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });

      if (!trimmed) {
        return new Response(JSON.stringify({ error: 'Komentar tidak boleh kosong' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Rate limit: 1 comment per 10 seconds (agar tidak spam bot namun nyaman untuk user)
      const { data: lastComment } = await supabaseAdmin
        .from('comments')
        .select('created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastComment) {
        const elapsed = Date.now() - new Date(lastComment.created_at).getTime();
        if (elapsed < 10_000) {
          const remaining = Math.ceil((10_000 - elapsed) / 1000);
          return new Response(
            JSON.stringify({ error: `Tunggu ${remaining} detik sebelum berkomentar lagi.` }),
            { status: 429, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }

      const { error } = await supabaseAdmin.from('comments').insert({
        user_id: auth.userId,
        content: trimmed,
        novel_id,
        chapter_id,
        parent_id,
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
