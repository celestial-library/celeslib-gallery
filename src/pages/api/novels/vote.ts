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

    // Cek apakah user sudah vote novel ini
    const { data: existingVote } = await supabaseAdmin
      .from('novel_votes')
      .select('id')
      .eq('user_id', userId)
      .eq('novel_id', novel_id)
      .limit(1)
      .maybeSingle();

    if (existingVote) {
      // Logika Batal Vote (Unvote)
      await supabaseAdmin.from('novel_votes').delete().eq('id', existingVote.id);
      
      const { error: rpcError } = await supabaseAdmin.rpc('decrement_novel_vote', {
        target_novel_id: novel_id,
      });
      
      if (rpcError) {
        console.error('RPC Decrement Vote Error:', rpcError);
      }

      return new Response(JSON.stringify({ success: true, action: 'unvoted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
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

    return new Response(JSON.stringify({ success: true, action: 'voted' }), {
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
