import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const GET: APIRoute = async ({ request, locals }) => {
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
    const auth = locals.auth();
    const currentUserId = auth?.userId || null;
    const userRole = (auth?.sessionClaims?.metadata as any)?.role;
    const isAdmin = userRole === 'admin';

    if (chapterId) {
      // Validate that chapter exists, is published, and belongs to a published novel (unless admin/author)
      const { data: chapter, error: chErr } = await supabaseAdmin
        .from('chapters')
        .select('id, status, novel_id, novels!chapters_novel_id_fkey(id, status, author_id)')
        .eq('id', chapterId)
        .maybeSingle();

      if (chErr || !chapter) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate' }
        });
      }

      const novel = Array.isArray(chapter.novels) ? chapter.novels[0] : chapter.novels;
      const isAuthor = Boolean(currentUserId && novel?.author_id === currentUserId);
      const isNovelPublic = novel?.status && novel.status !== 'pending' && novel.status !== 'rejected' && novel.status !== 'draft';
      const isChapterPublic = chapter.status === 'published';

      if (!isAdmin && !isAuthor && (!isNovelPublic || !isChapterPublic)) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate' }
        });
      }
    } else if (novelId) {
      // Validate that novel exists and is published (unless admin/author)
      const { data: novel, error: novErr } = await supabaseAdmin
        .from('novels')
        .select('id, status, author_id')
        .eq('id', novelId)
        .maybeSingle();

      if (novErr || !novel) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate' }
        });
      }

      const isAuthor = Boolean(currentUserId && novel.author_id === currentUserId);
      const isNovelPublic = novel.status !== 'pending' && novel.status !== 'rejected' && novel.status !== 'draft';

      if (!isAdmin && !isAuthor && !isNovelPublic) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate' }
        });
      }
    }

    let query = supabaseAdmin
      .from('comments')
      .select('id, content, created_at, parent_id, novel_id, chapter_id, user_id, profiles(username, avatar_url), comment_likes(user_id)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (chapterId) {
      query = query.eq('chapter_id', chapterId);
    } else if (novelId) {
      query = query.eq('novel_id', novelId).is('chapter_id', null);
    }

    const { data, error } = await query;

    if (error) throw error;

    const sanitizedData = (data || []).map((c: any) => {
      const likes = Array.isArray(c.comment_likes) ? c.comment_likes : [];
      const likesCount = likes.length;
      const likedByMe = currentUserId ? likes.some((l: any) => l.user_id === currentUserId) : false;
      const isMyComment = currentUserId ? c.user_id === currentUserId : false;

      return {
        id: c.id,
        content: c.content,
        created_at: c.created_at,
        parent_id: c.parent_id,
        novel_id: c.novel_id,
        chapter_id: c.chapter_id,
        profiles: c.profiles,
        likes_count: likesCount,
        liked_by_me: likedByMe,
        is_my_comment: isMyComment,
        // Keep comment_likes with user_id sanitized for backwards compatibility
        comment_likes: likedByMe && currentUserId ? [{ id: null, user_id: currentUserId }] : [],
        user_id: isMyComment && currentUserId ? currentUserId : '',
      };
    });

    return new Response(JSON.stringify({ data: sanitizedData }), {
      status: 200,
      headers: { 
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    });
  } catch (error: any) {
    console.error('Comments list fetch error:', error);
    return new Response(JSON.stringify({ error: 'Gagal memuat komentar' }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
