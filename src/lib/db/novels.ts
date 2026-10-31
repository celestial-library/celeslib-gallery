import { supabaseAdmin } from '../supabase';

export async function syncNovelStats(novelId: string) {
  try {
    const { data: chapters, count } = await supabaseAdmin
      .from('chapters')
      .select('id, chapter_number', { count: 'exact' })
      .eq('novel_id', novelId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false })
      .limit(1);

    const exactCount = count || 0;
    const latestChapter = chapters?.[0];
    const latestNumber = latestChapter?.chapter_number || 0;
    const latestChapterId = latestChapter?.id || null;

    await supabaseAdmin
      .from('novels')
      .update({
        chapter_count: exactCount,
        latest_chapter_number: latestNumber,
        latest_chapter_id: latestChapterId,
        updated_at: new Date().toISOString()
      })
      .eq('id', novelId);
  } catch (e) {
    console.error('Failed to sync novel stats:', e);
  }
}
