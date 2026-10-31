import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const GET: APIRoute = async ({ request, locals, clientAddress }) => {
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

    if (!userId && !ipAddress) {
      return new Response(JSON.stringify({ hasVoted: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(request.url);
    const chapter_id = url.searchParams.get('chapter_id');
    const novel_id = url.searchParams.get('novel_id');

    if (!chapter_id && !novel_id) {
      return new Response(JSON.stringify({ error: 'chapter_id or novel_id is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const identifierCol = userId ? 'user_id' : 'ip_address';
    const identifierVal = userId || ipAddress;

    let query = supabaseAdmin
      .from('novel_votes')
      .select('id')
      .eq(identifierCol, identifierVal)
      .limit(1);
      
    if (chapter_id) {
      query = query.eq('chapter_id', chapter_id);
    } else if (novel_id) {
      query = query.eq('novel_id', novel_id).is('chapter_id', null);
    }

    const { data: vote } = await query.maybeSingle();

    return new Response(JSON.stringify({ hasVoted: !!vote }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Vote Status API Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
