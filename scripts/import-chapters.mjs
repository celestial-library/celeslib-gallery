import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';

// Pastikan environment variable Supabase tersedia
const supabaseUrl = process.env.PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('[ERROR] PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment or .env');
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false }
});

// Helper: Parse CLI Arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    book: '',
    novel: '',
    from: 1,
    to: Infinity,
    all: false,
    volume: null,
    status: 'published',
    dryRun: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--book' && args[i + 1]) {
      options.book = args[++i];
    } else if (arg === '--novel' && args[i + 1]) {
      options.novel = args[++i];
    } else if (arg === '--from' && args[i + 1]) {
      options.from = parseFloat(args[++i]);
    } else if (arg === '--to' && args[i + 1]) {
      options.to = parseFloat(args[++i]);
    } else if (arg === '--all') {
      options.all = true;
    } else if (arg === '--volume' && args[i + 1]) {
      options.volume = args[++i];
    } else if (arg === '--status' && args[i + 1]) {
      options.status = args[++i];
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    }
  }

  return options;
}

// Helper: Convert Markdown body to Celeslib HTML format
export function convertMarkdownToHtml(markdownText) {
  if (!markdownText) return '';

  // Jika teks sudah berisi tag HTML paragraf, kembalikan langsung
  if (markdownText.includes('<p>') || markdownText.includes('<div>')) {
    return markdownText.trim();
  }

  // Pecah paragraf berdasarkan baris kosong
  const paragraphs = markdownText
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);

  const htmlParagraphs = paragraphs.map(p => {
    // 1. Ganti inner newlines dengan <br>
    let text = p.replace(/\n/g, '<br>');

    // 2. Bold-Italic (***teks*** atau ___teks___)
    text = text.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');

    // 3. Bold (**teks** atau __teks__)
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // 4. Italic (*teks* atau _teks_)
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

    return `<p>${text}</p>`;
  });

  return htmlParagraphs.join('\n');
}

// Helper: Parse YAML frontmatter & markdown chapter content
export function parseChapterFile(rawFileText, filename) {
  let title = '';
  let chapterNumber = null;
  let volume = null;
  let status = 'published';
  let body = rawFileText;

  // Ekstrak YAML Frontmatter
  const fmMatch = rawFileText.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmContent = fmMatch[1];
    body = fmMatch[2].trim();

    fmContent.split('\n').forEach(line => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > -1) {
        const key = line.slice(0, colonIdx).trim().toLowerCase();
        const val = line.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key === 'title') title = val;
        if (key === 'number' || key === 'chapter_number' || key === 'ch') {
          const num = parseFloat(val);
          if (!isNaN(num)) chapterNumber = num;
        }
        if (key === 'volume' || key === 'vol') volume = val;
        if (key === 'status' && val.toLowerCase() === 'draft') status = 'draft';
      }
    });
  }

  // Fallback chapter_number dari nama file (misal: chapter-01.md -> 1)
  if (chapterNumber === null) {
    const fileNumMatch = filename.match(/(?:chapter|bab|ch)[-_ ]*0*(\d+(?:\.\d+)?)/i) || filename.match(/0*(\d+(?:\.\d+)?)/);
    if (fileNumMatch) {
      chapterNumber = parseFloat(fileNumMatch[1]);
    }
  }

  // Hapus redundant Markdown Heading (# Bab X: Judul / # Chapter X: Judul)
  // Pembaca Celeslib (src/pages/read/[id].astro) sudah merender heading bab di header halaman
  const headingMatch = body.match(/^#+\s*(?:Bab|Chapter)?\s*[\d.:]*\s*(.+)$/m);
  if (headingMatch) {
    if (!title) {
      title = headingMatch[1].trim();
    }
    // Hapus seluruh baris heading tersebut dari body
    body = body.replace(headingMatch[0], '').trim();
  }

  // Fallback jika judul masih kosong
  if (!title) {
    title = `Chapter ${chapterNumber || 1}`;
  }

  // Konversi body markdown menjadi format HTML
  const contentHtml = convertMarkdownToHtml(body);

  return {
    title,
    chapter_number: chapterNumber !== null ? chapterNumber : 1,
    volume,
    status,
    content: contentHtml
  };
}

// Helper: Sinkronisasi statistik novel setelah batch insert
async function syncNovelStats(novelId) {
  const { data: chapters, count, error } = await supabaseAdmin
    .from('chapters')
    .select('id, chapter_number', { count: 'exact' })
    .eq('novel_id', novelId)
    .eq('status', 'published')
    .order('chapter_number', { ascending: false })
    .limit(1);

  if (error) {
    console.error('[WARN] Failed to count chapters for novel sync:', error.message);
    return;
  }

  const exactCount = count || 0;
  const latestChapter = chapters?.[0];
  const latestNumber = latestChapter?.chapter_number || 0;
  const latestChapterId = latestChapter?.id || null;

  const { error: updateErr } = await supabaseAdmin
    .from('novels')
    .update({
      chapter_count: exactCount,
      latest_chapter_number: latestNumber,
      latest_chapter_id: latestChapterId,
      updated_at: new Date().toISOString()
    })
    .eq('id', novelId);

  if (updateErr) {
    console.error('[WARN] Failed to update novel stats:', updateErr.message);
  } else {
    console.log(`[INFO] Novel stats synced: ${exactCount} chapters, latest #${latestNumber} (${latestChapterId})`);
  }
}

// Main Execution
async function main() {
  const opts = parseArgs();

  if (!opts.book) {
    console.error('[ERROR] Flag --book "<Book Name>" wajib disertakan.');
    console.error('Contoh: node --env-file=.env scripts/import-chapters.mjs --book "Reverend Insanity" --all');
    process.exit(1);
  }

  // 1. Tentukan path folder terjemahan
  const translationBase = '/home/marenyole/Books/Translation';
  const bookDir = join(translationBase, opts.book);
  const chaptersDir = join(bookDir, 'chapters');

  if (!existsSync(chaptersDir)) {
    console.error(`[ERROR] Direktori chapters tidak ditemukan di: ${chaptersDir}`);
    process.exit(1);
  }

  console.log(`[INFO] Menelusuri berkas dari: ${chaptersDir}`);

  // 2. Cari ID Novel di Supabase
  let novelQuery = supabaseAdmin.from('novels').select('id, title, slug, chapter_count, latest_chapter_number');
  if (opts.novel) {
    novelQuery = novelQuery.or(`id.eq.${opts.novel},slug.eq.${opts.novel}`);
  } else {
    // Cari yang cocok dengan judul buku
    novelQuery = novelQuery.ilike('title', `%${opts.book.replace(/ Volume \d+/i, '').trim()}%`);
  }

  const { data: novels, error: novelErr } = await novelQuery;
  if (novelErr || !novels || novels.length === 0) {
    console.error(`[ERROR] Novel tidak ditemukan di database untuk pencarian: "${opts.novel || opts.book}"`);
    process.exit(1);
  }

  const targetNovel = novels[0];
  console.log(`[INFO] Target Novel: "${targetNovel.title}" (ID: ${targetNovel.id}, Slug: ${targetNovel.slug})`);
  console.log(`[INFO] Status DB saat ini: ${targetNovel.chapter_count} bab terdaftar, bab terakhir #${targetNovel.latest_chapter_number}`);

  // 3. Baca dan urutkan berkas chapter
  const files = readdirSync(chaptersDir)
    .filter(f => f.endsWith('.md') && f !== '_index.md')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  console.log(`[INFO] Ditemukan ${files.length} berkas chapter di direktori.`);

  // 4. Filter berdasarkan range --from / --to
  const staged = [];
  for (const filename of files) {
    const fullPath = join(chaptersDir, filename);
    const rawContent = readFileSync(fullPath, 'utf-8');
    const parsed = parseChapterFile(rawContent, filename);

    if (opts.volume) {
      parsed.volume = opts.volume;
    }
    if (opts.status) {
      parsed.status = opts.status;
    }

    if (parsed.chapter_number >= opts.from && parsed.chapter_number <= opts.to) {
      staged.push({
        novel_id: targetNovel.id,
        chapter_number: parsed.chapter_number,
        title: parsed.title,
        volume: parsed.volume,
        content: parsed.content,
        status: parsed.status,
        is_premium: false
      });
    }
  }

  if (staged.length === 0) {
    console.log(`[WARN] Tidak ada chapter yang cocok dalam rentang bab ${opts.from} - ${opts.to}.`);
    return;
  }

  console.log(`[INFO] Siap mengimpor ${staged.length} bab (Bab #${staged[0].chapter_number} sampai #${staged[staged.length - 1].chapter_number}).`);

  if (opts.dryRun) {
    console.log('[INFO] Mode --dry-run aktif. Pratinjau bab pertama:');
    console.log({
      novel_id: staged[0].novel_id,
      chapter_number: staged[0].chapter_number,
      title: staged[0].title,
      volume: staged[0].volume,
      status: staged[0].status,
      contentPreview: staged[0].content.substring(0, 200) + '...'
    });
    console.log('[INFO] Dry run selesai. Tidak ada data yang diubah di database.');
    return;
  }

  // 5. Eksekusi Batch Insert dalam chunk 50
  const CHUNK_SIZE = 50;
  let insertedCount = 0;

  for (let i = 0; i < staged.length; i += CHUNK_SIZE) {
    const chunk = staged.slice(i, i + CHUNK_SIZE);
    
    // Periksa bab yang sudah ada agar tidak duplikat
    const chunkNumbers = chunk.map(c => c.chapter_number);
    const { data: existingRows } = await supabaseAdmin
      .from('chapters')
      .select('id, chapter_number')
      .eq('novel_id', targetNovel.id)
      .in('chapter_number', chunkNumbers);

    const existingMap = new Map((existingRows || []).map(r => [r.chapter_number, r.id]));

    const toInsert = [];
    const toUpdate = [];

    chunk.forEach(item => {
      const existingId = existingMap.get(item.chapter_number);
      if (existingId) {
        toUpdate.push({ id: existingId, ...item });
      } else {
        toInsert.push(item);
      }
    });

    if (toInsert.length > 0) {
      const { error: insertErr } = await supabaseAdmin.from('chapters').insert(toInsert);
      if (insertErr) {
        throw new Error(`Gagal insert chunk ${i + 1}-${i + chunk.length}: ${insertErr.message}`);
      }
    }

    for (const updateItem of toUpdate) {
      const { id, ...data } = updateItem;
      const { error: updateErr } = await supabaseAdmin.from('chapters').update(data).eq('id', id);
      if (updateErr) {
        throw new Error(`Gagal update chapter #${updateItem.chapter_number}: ${updateErr.message}`);
      }
    }

    insertedCount += chunk.length;
    console.log(`[PROGRESS] Berhasil memproses ${insertedCount}/${staged.length} bab...`);
  }

  // 6. Sinkronkan statistik novel
  await syncNovelStats(targetNovel.id);

  console.log(`[SUCCESS] Selesai mengimpor ${insertedCount} bab ke novel "${targetNovel.title}".`);
}

main().catch(err => {
  console.error('[FATAL]', err.message || err);
  process.exit(1);
});
