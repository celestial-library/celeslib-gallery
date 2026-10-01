import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const userRole = (auth.sessionClaims?.metadata as any)?.role;
  if (userRole !== 'admin') {
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
  }

  const formData = await request.formData();
  const novelId = formData.get('novel_id')?.toString();
  const action = formData.get('action')?.toString();

  if (!novelId || !action) {
    return new Response(JSON.stringify({ error: 'Bad Request' }), { status: 400 });
  }

  try {
    if (action === 'set_volume') {
      const volName = formData.get('volume_name')?.toString();
      const startCh = parseFloat(formData.get('start_ch')?.toString() || '0');
      const endCh = parseFloat(formData.get('end_ch')?.toString() || '0');
      
      if (volName && startCh > 0 && endCh >= startCh) {
        const { error } = await supabaseAdmin
          .from('chapters')
          .update({ volume: volName })
          .eq('novel_id', novelId)
          .gte('chapter_number', startCh)
          .lte('chapter_number', endCh);
          
        if (error) throw error;
      }
    } else if (action === 'reset_volume') {
      const { error } = await supabaseAdmin
        .from('chapters')
        .update({ volume: 'Volume 01' })
        .eq('novel_id', novelId);
        
      if (error) throw error;
    }

    return redirect(request.headers.get('referer') || `/admin/novels/chapters?novel_id=${novelId}`);
  } catch (error) {
    console.error('Volume update error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};
