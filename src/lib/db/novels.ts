import { supabaseAdmin } from '../supabase';

export async function syncNovelStats(novelId: string) {
  try {
    const { data: chapters, count } = await supabaseAdmin
      .from('chapters')
      .select('chapter_number', { count: 'exact' })
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false })
      .limit(1);

    const exactCount = count || 0;
    const latestNumber = chapters?.[0]?.chapter_number || 0;

    await supabaseAdmin
      .from('novels')
      .update({
        chapter_count: exactCount,
        latest_chapter_number: latestNumber,
        updated_at: new Date().toISOString()
      })
      .eq('id', novelId);
  } catch (e) {
    console.error('Failed to sync novel stats:', e);
  }
}
