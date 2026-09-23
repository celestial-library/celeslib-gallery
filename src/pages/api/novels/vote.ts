import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { novel_id, chapter_id } = await request.json() as any;
    if (!novel_id || !chapter_id) {
      return new Response(JSON.stringify({ error: 'novel_id and chapter_id are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 1. Cek Lockout (Spam block)
    const { data: lockData } = await supabaseAdmin
      .from('vote_locks')
      .select('locked_until')
      .eq('user_id', userId)
      .maybeSingle();

    if (lockData) {
      const lockTime = new Date(lockData.locked_until).getTime();
      const now = Date.now();
      if (lockTime > now) {
        const remainingMinutes = Math.ceil((lockTime - now) / 60000);
        return new Response(JSON.stringify({ error: `Aktivitas mencurigakan terdeteksi. Anda diblokir selama ${remainingMinutes} menit.` }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // 2. Cek apakah sudah vote di CHAPTER ini
    const { data: existingVote } = await supabaseAdmin
      .from('novel_votes')
      .select('id')
      .eq('user_id', userId)
      .eq('chapter_id', chapter_id)
      .limit(1)
      .maybeSingle();

    if (existingVote) {
      // LOGIKA UNVOTE
      await supabaseAdmin.from('novel_votes').delete().eq('id', existingVote.id);
      await supabaseAdmin.rpc('decrement_novel_vote', { target_novel_id: novel_id });
      await supabaseAdmin.from('vote_logs').insert([{ user_id: userId, novel_id, chapter_id, action: 'unvoted' }]);

      await checkSpamAndLock(userId);

      return new Response(JSON.stringify({ success: true, action: 'unvoted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } else {
      // LOGIKA VOTE
      // Cek apakah ada vote di chapter APAPUN dalam 1 menit terakhir
      const { data: lastVote } = await supabaseAdmin
        .from('novel_votes')
        .select('created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastVote) {
        const lastVoteTime = new Date(lastVote.created_at).getTime();
        const diffInMinutes = (Date.now() - lastVoteTime) / 60000;
        if (diffInMinutes < 1) {
          return new Response(JSON.stringify({ error: 'Terlalu cepat. Harap tunggu 1 menit sebelum voting di chapter lain.' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Insert vote
      await supabaseAdmin.from('novel_votes').insert([{ user_id: userId, novel_id, chapter_id }]);
      await supabaseAdmin.rpc('increment_novel_vote', { target_novel_id: novel_id });
      await supabaseAdmin.from('vote_logs').insert([{ user_id: userId, novel_id, chapter_id, action: 'voted' }]);

      await checkSpamAndLock(userId);

      return new Response(JSON.stringify({ success: true, action: 'voted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (error) {
    console.error('Vote API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

async function checkSpamAndLock(userId: string) {
  // Cek apakah user melakukan >= 10 aksi dalam 1 menit terakhir
  const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
  const { count } = await supabaseAdmin
    .from('vote_logs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', oneMinuteAgo);

  if (count && count >= 10) {
    // Kunci selama 5 menit
    const lockedUntil = new Date(Date.now() + 5 * 60000).toISOString();
    await supabaseAdmin.from('vote_locks').upsert({ user_id: userId, locked_until: lockedUntil });
  }
}
