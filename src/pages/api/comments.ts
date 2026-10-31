import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

function sanitizeComment(text: string): string {
  return text
    .replace(/<[^>]*>/g, '') // Hapus tag HTML demi keamanan tanpa merusak runtime Cloudflare Worker
    .trim();
}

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

    if (action === 'add_comment') {
      const content = body.content as string | undefined;
      const rawNovelId = (body.novel_id as string | undefined)?.trim();
      const rawChapterId = (body.chapter_id as string | undefined)?.trim();
      const rawParentId = (body.parent_id as string | undefined)?.trim();
      
      const novel_id = rawNovelId || null;
      const chapter_id = rawChapterId || null;
      const parent_id = rawParentId || null;

      const rawContent = typeof content === 'string' ? content : '';
      const trimmed = sanitizeComment(rawContent);

      if (!trimmed) {
        return new Response(JSON.stringify({ error: 'Komentar tidak boleh kosong' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (trimmed.length > 2000) {
        return new Response(JSON.stringify({ error: 'Komentar maksimal 2000 karakter' }), {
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

      let { error } = await supabaseAdmin.from('comments').insert({
        user_id: auth.userId,
        content: trimmed,
        novel_id,
        chapter_id,
        parent_id,
      });

      if (error && error.code === '23503') {
        // Fallback: minimal profile creation if profile row not synced yet
        await supabaseAdmin.from('profiles').upsert({
          id: auth.userId,
          username: `reader_${auth.userId.slice(-6)}`,
        }, { onConflict: 'id' });

        const retry = await supabaseAdmin.from('comments').insert({
          user_id: auth.userId,
          content: trimmed,
          novel_id,
          chapter_id,
          parent_id,
        });
        error = retry.error;
      }

      if (error) {
        console.error('Comment insert error:', error.message);
        return new Response(JSON.stringify({ error: 'Gagal menambahkan komentar' }), {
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

      const userRole = (auth.sessionClaims?.metadata as { role?: string } | undefined)?.role;
      let query = supabaseAdmin.from('comments').delete().eq('id', comment_id);
      if (userRole !== 'admin' && userRole !== 'moderator') {
        query = query.eq('user_id', auth.userId);
      }
      const { error } = await query;

      if (error) {
        console.error('Comment delete error:', error.message);
        return new Response(JSON.stringify({ error: 'Gagal menghapus komentar' }), {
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
        let { error } = await supabaseAdmin.from('comment_likes').insert({
          comment_id,
          user_id: auth.userId,
        });

        if (error && error.code === '23503') {
          await supabaseAdmin.from('profiles').upsert({
            id: auth.userId,
            username: `reader_${auth.userId.slice(-6)}`,
          }, { onConflict: 'id' });

          const retry = await supabaseAdmin.from('comment_likes').insert({
            comment_id,
            user_id: auth.userId,
          });
          error = retry.error;
        }

        if (error) {
          console.error('Comment like insert error:', error.message);
          return new Response(JSON.stringify({ error: 'Gagal menyukai komentar' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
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
    console.error('Comments API error:', err);
    return new Response(JSON.stringify({ error: 'Gagal memproses komentar' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
