import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const formData = await request.formData();
  const novelId = formData.get('novel_id')?.toString();
  const action = formData.get('action')?.toString();

  if (!novelId || action !== 'remove_bookmark') {
    return new Response(JSON.stringify({ error: 'Bad Request' }), { status: 400 });
  }

  try {
    const { error } = await supabaseAdmin
      .from('user_library')
      .delete()
      .eq('user_id', auth.userId)
      .eq('novel_id', novelId);
      
    if (error) throw error;

    const referer = request.headers.get('referer');
    let redirectUrl = '/library?tab=bookmarks';
    if (referer) {
      try {
        const refUrl = new URL(referer);
        const reqUrl = new URL(request.url);
        if (
          refUrl.origin === reqUrl.origin &&
          refUrl.pathname.startsWith('/') &&
          !refUrl.pathname.startsWith('//') &&
          !refUrl.pathname.startsWith('/\\')
        ) {
          redirectUrl = `${refUrl.pathname}${refUrl.search}${refUrl.hash}`;
        }
      } catch {}
    }
    return redirect(redirectUrl);
  } catch (error) {
    console.error('Bookmark remove error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};
