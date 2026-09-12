import type { APIRoute } from 'astro';
import { supabase, supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request }) => {
  try {
    const { novel_id } = (await request.json()) as { novel_id: string };

    if (!novel_id) {
      return new Response(JSON.stringify({ error: 'novel_id required' }), { status: 400 });
    }

    // Eksekusi increment_views RPC di background
    const { error } = await supabaseAdmin.rpc('increment_views', { novel_id });

    if (error) {
      console.error('Error incrementing views:', error.message);
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
