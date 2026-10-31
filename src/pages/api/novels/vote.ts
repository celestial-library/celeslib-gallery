import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  try {
    const { userId } = locals.auth();
    let ipAddress = clientAddress || '';
    if (ipAddress.includes(',')) {
      ipAddress = ipAddress.split(',')[0].trim();
    }
    if (ipAddress === 'unknown') {
      ipAddress = '';
    } else if (ipAddress === '::1') {
      ipAddress = import.meta.env.DEV ? '127.0.0.1' : '';
    }

    const body = await request.json() as any;
    const novel_id = body.novel_id;
    const chapter_id = body.chapter_id || null;

    if (!novel_id) {
      return new Response(JSON.stringify({ error: 'novel_id is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!userId && !ipAddress) {
      return new Response(JSON.stringify({ error: 'Client identity required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const identifierCol = userId ? 'user_id' : 'ip_address';
    const identifierVal = userId || ipAddress;

    // 1. Cek Lockout (Spam block)
    const { data: lockData } = await supabaseAdmin
      .from('vote_locks')
      .select('locked_until')
      .eq(identifierCol, identifierVal)
      .order('locked_until', { ascending: false })
      .limit(1)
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

    // 2. Cek apakah sudah vote
    let query = supabaseAdmin
      .from('novel_votes')
      .select('id')
      .eq(identifierCol, identifierVal)
      .eq('novel_id', novel_id);
      
    if (chapter_id) {
      query = query.eq('chapter_id', chapter_id);
    } else {
      query = query.is('chapter_id', null);
    }

    const { data: existingVotes, error: existingError } = await query.limit(1);
    
    if (existingError) {
      console.error('existingVote Error:', existingError);
    }

    const existingVote = existingVotes && existingVotes.length > 0 ? existingVotes[0] : null;

    if (existingVote) {
      // LOGIKA UNVOTE: Hanya decrement jika baris benar-benar terhapus
      const { data: deletedRows, error: delErr } = await supabaseAdmin
        .from('novel_votes')
        .delete()
        .eq('id', existingVote.id)
        .select('id');

      if (delErr) {
        console.error("DELETE ERROR:", delErr);
        return new Response(JSON.stringify({ error: 'Gagal membatalkan vote di database.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (deletedRows && deletedRows.length > 0) {
        const { error: rpcErr } = await supabaseAdmin.rpc('decrement_novel_vote', { target_novel_id: novel_id });
        if (rpcErr) console.error("RPC DECREMENT ERROR:", rpcErr);
      }

      await supabaseAdmin.from('vote_logs').insert([{ 
        user_id: userId || null, 
        ip_address: ipAddress || null, 
        novel_id, 
        chapter_id, 
        action: 'unvoted' 
      }]);

      await checkSpamAndLock(identifierCol, identifierVal);

      return new Response(JSON.stringify({ success: true, action: 'unvoted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } else {
      // LOGIKA VOTE
      const { data: lastVote } = await supabaseAdmin
        .from('novel_votes')
        .select('created_at')
        .eq(identifierCol, identifierVal)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastVote) {
        const lastVoteTime = new Date(lastVote.created_at).getTime();
        const diffInMinutes = (Date.now() - lastVoteTime) / 60000;
        if (diffInMinutes < 1) {
          return new Response(JSON.stringify({ error: 'Terlalu cepat. Harap tunggu 1 menit sebelum voting.' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Insert vote
      const { error: insErr } = await supabaseAdmin.from('novel_votes').insert([{ 
        user_id: userId || null, 
        ip_address: ipAddress || null, 
        novel_id, 
        chapter_id 
      }]);

      if (insErr) {
        if ((insErr as any).code === '23505') {
          return new Response(JSON.stringify({ error: 'Anda sudah memberikan vote.' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        console.error("INSERT VOTE ERROR:", insErr);
        return new Response(JSON.stringify({ error: 'Gagal mencatat vote di database.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const { error: rpcErr } = await supabaseAdmin.rpc('increment_novel_vote', { target_novel_id: novel_id });
      if (rpcErr) console.error("RPC INCREMENT ERROR:", rpcErr);

      await supabaseAdmin.from('vote_logs').insert([{ 
        user_id: userId || null, 
        ip_address: ipAddress || null, 
        novel_id, 
        chapter_id, 
        action: 'voted' 
      }]);

      await checkSpamAndLock(identifierCol, identifierVal);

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

async function checkSpamAndLock(identifierCol: string, identifierVal: string) {
  if (!identifierVal) {
    return;
  }
  const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
  const { count } = await supabaseAdmin
    .from('vote_logs')
    .select('*', { count: 'exact', head: true })
    .eq(identifierCol, identifierVal)
    .gte('created_at', oneMinuteAgo);

  if (count && count >= 10) {
    const lockedUntil = new Date(Date.now() + 5 * 60000).toISOString();
    await supabaseAdmin.from('vote_locks').insert([{ [identifierCol]: identifierVal, locked_until: lockedUntil }]);
  }
}
