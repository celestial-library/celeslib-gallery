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

    const { novel_id } = await request.json() as any;
    if (!novel_id) {
      return new Response(JSON.stringify({ error: 'novel_id is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Cek kapan terakhir kali user ini vote novel ini
    const { data: lastVote } = await supabaseAdmin
      .from('novel_votes')
      .select('created_at')
      .eq('user_id', userId)
      .eq('novel_id', novel_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (lastVote) {
      const lastVoteTime = new Date(lastVote.created_at).getTime();
      const currentTime = new Date().getTime();
      const diffInMinutes = (currentTime - lastVoteTime) / 1000 / 60;

      if (diffInMinutes < 1) {
        return new Response(
          JSON.stringify({ error: 'Terlalu cepat. Harap tunggu 1 menit sebelum voting lagi.' }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Insert ke novel_votes
    const { error: insertError } = await supabaseAdmin
      .from('novel_votes')
      .insert([{ user_id: userId, novel_id }]);

    if (insertError) {
      console.error('Insert Vote Error:', insertError);
      return new Response(JSON.stringify({ error: 'Gagal mencatat vote' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Eksekusi RPC untuk increment vote_count di tabel novels
    const { error: rpcError } = await supabaseAdmin.rpc('increment_novel_vote', {
      target_novel_id: novel_id,
    });

    if (rpcError) {
      console.error('RPC Increment Vote Error:', rpcError);
      // Tetap kembalikan success karena vote-nya sudah masuk, walau denormalisasinya gagal
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Vote API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
