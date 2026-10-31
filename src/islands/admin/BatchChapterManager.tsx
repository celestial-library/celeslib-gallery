import React, { useState, useRef } from 'react';
import { ArrowLeft, UploadCloud, FolderUp, FileText, Code, Split, Check, List, Trash2, Eye, Inbox, X, Upload } from 'lucide-react';
import { sanitizeChapterContent, escapeHtml } from '../../lib/sanitize';

interface NovelInfo {
  id: string;
  title: string;
  slug?: string;
}

interface BatchChapterManagerProps {
  novel: NovelInfo;
  existingLatestChapter?: number;
  existingVolumes?: string[];
  backUrl?: string;
}

interface StagedChapter {
  id: string;
  title: string;
  chapter_number: number;
  volume: string;
  status: 'draft' | 'published';
  content: string;
  word_count: number;
}

export default function BatchChapterManager({
  novel,
  existingLatestChapter = 0,

  backUrl = `/admin/novels/chapters?novel_id=${novel?.id}`
}: BatchChapterManagerProps) {
  const [activeTab, setActiveTab] = useState<'files' | 'text' | 'json'>('files');
  const [stagedChapters, setStagedChapters] = useState<StagedChapter[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ percent: 0, label: '' });

  // Input states
  const [delimiterPreset, setDelimiterPreset] = useState('markdown-heading');
  const [customDelimiter, setCustomDelimiter] = useState('');
  const [rawText, setRawText] = useState('');
  const [rawJson, setRawJson] = useState('');
  
  // Quick Actions states
  const [globalVolume, setGlobalVolume] = useState('');
  const [renumberStart, setRenumberStart] = useState<number>(existingLatestChapter + 1);

  // Preview Modal state
  const [previewChapter, setPreviewChapter] = useState<StagedChapter | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helpers
  const calcWordCount = (text: string) => {
    if (!text) return 0;
    const stripped = text.replace(/<[^>]+>/g, ' ');
    return stripped.trim().split(/\s+/).filter(Boolean).length;
  };

  const formatContentToHtml = (text: string) => {
    if (!text) return '';
    if (text.includes('<p>') || text.includes('<div>')) return sanitizeChapterContent(text);
    return text
      .split(/\n{2,}/)
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('\n');
  };

  const parseMarkdownFile = (fileText: string, filename: string) => {
    let title = '';
    let chapterNumber: number | null = null;
    let volume: string | null = null;
    let status: 'draft' | 'published' = 'draft';
    let content = fileText;

    const fmMatch = fileText.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
    if (fmMatch) {
      const fmContent = fmMatch[1];
      content = fmMatch[2].trim();

      fmContent.split('\n').forEach(line => {
        const colonIdx = line.indexOf(':');
        if (colonIdx > -1) {
          const key = line.slice(0, colonIdx).trim().toLowerCase();
          const val = line.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
          if (key === 'title') title = val;
          if (['number', 'chapter_number', 'ch'].includes(key)) {
            const num = parseFloat(val);
            if (!isNaN(num)) chapterNumber = num;
          }
          if (['volume', 'vol'].includes(key)) volume = val;
          if (key === 'status' && val.toLowerCase() === 'published') status = 'published';
        }
      });
    }

    if (chapterNumber === null) {
      const fileNumMatch = filename.match(/(?:chapter|bab|ch)[-_ ]*0*(\d+(?:\.\d+)?)/i) || filename.match(/0*(\d+(?:\.\d+)?)/);
      if (fileNumMatch) chapterNumber = parseFloat(fileNumMatch[1]);
    }

    const headingMatch = content.match(/^#+\s*(?:Bab|Chapter)?\s*[\d.:]*\s*(.+)$/m);
    if (!title && headingMatch) {
      title = headingMatch[1].trim();
      content = content.replace(headingMatch[0], '').trim();
    }

    if (!title) {
      title = filename.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    }

    return {
      title,
      chapter_number: chapterNumber !== null ? chapterNumber : 1,
      volume: volume || '',
      status,
      content: formatContentToHtml(content)
    };
  };

  const processFiles = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    fileList.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    let currentStartNum = stagedChapters.length > 0 
      ? Math.max(...stagedChapters.map(c => c.chapter_number)) + 1 
      : existingLatestChapter + 1;

    const newChapters: StagedChapter[] = [];

    for (const file of fileList) {
      const text = await file.text();
      const parsed = parseMarkdownFile(text, file.name);

      if (parsed.chapter_number === 1 && !file.name.match(/1\b/)) {
        parsed.chapter_number = currentStartNum;
      }
      currentStartNum = Math.floor(parsed.chapter_number) + 1;

      newChapters.push({
        id: 'temp_' + Math.random().toString(36).substring(2, 9),
        title: parsed.title,
        chapter_number: parsed.chapter_number,
        volume: parsed.volume,
        status: parsed.status,
        content: parsed.content,
        word_count: calcWordCount(parsed.content)
      });
    }

    setStagedChapters(prev => [...prev, ...newChapters]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files) processFiles(e.dataTransfer.files);
  };

  const handleParseRawText = () => {
    if (!rawText.trim()) { window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Teks belum diisi.', type: 'error' } })); return; }

    let delimiterRegex;
    if (delimiterPreset === 'markdown-heading') delimiterRegex = /(?=^#{1,3}\s*(?:Chapter|Bab)?\s*\d+)/gmi;
    else if (delimiterPreset === 'triple-dash') delimiterRegex = /(?=^---\s*$)/gm;
    else if (delimiterPreset === 'triple-equal') delimiterRegex = /(?=^===\s*(?:Chapter|Bab)?\s*.*===\s*$)/gmi;
    else {
      if (!customDelimiter.trim()) { window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Masukkan pola regex pemisah kustom.', type: 'error' } })); return; }
      try {
        delimiterRegex = new RegExp(`(?=${customDelimiter})`, 'gm');
      } catch (err) {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Format regex kustom tidak valid.', type: 'error' } }));
        return;
      }
    }

    const chunks = rawText.split(delimiterRegex).map(c => c.trim()).filter(Boolean);
    if (chunks.length === 0) { window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Tidak ada bab yang terdeteksi.', type: 'error' } })); return; }

    let currentNum = stagedChapters.length > 0 
      ? Math.max(...stagedChapters.map(c => c.chapter_number)) + 1 
      : existingLatestChapter + 1;

    const newChapters: StagedChapter[] = chunks.map(chunk => {
      let title = '';
      let chapterNumber = currentNum;
      let body = chunk;

      const firstLineEnd = chunk.indexOf('\n');
      const firstLine = firstLineEnd > -1 ? chunk.substring(0, firstLineEnd).trim() : chunk;
      const headingMatch = firstLine.match(/^(?:#+\s*|===\s*|---\s*)?(?:Bab|Chapter)?\s*0*(\d+(?:\.\d+)?)\s*[:\-–—]?\s*(.*?)(?:===)?$/i);

      if (headingMatch) {
        chapterNumber = parseFloat(headingMatch[1]);
        title = headingMatch[2]?.trim() || `Chapter ${chapterNumber}`;
        body = firstLineEnd > -1 ? chunk.substring(firstLineEnd).trim() : '';
      } else {
        title = `Chapter ${chapterNumber}`;
      }

      currentNum = Math.floor(chapterNumber) + 1;

      return {
        id: 'temp_' + Math.random().toString(36).substring(2, 9),
        title,
        chapter_number: chapterNumber,
        volume: '',
        status: 'draft',
        content: formatContentToHtml(body),
        word_count: calcWordCount(body)
      };
    });

    setStagedChapters(prev => [...prev, ...newChapters]);
    setRawText('');
  };

  const handleParseJson = () => {
    if (!rawJson.trim()) { window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'JSON belum diisi.', type: 'error' } })); return; }
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) { window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Format JSON harus berupa Array.', type: 'error' } })); return; }

      const newChapters: StagedChapter[] = parsed.map((item, idx) => {
        const num = item.chapter_number !== undefined ? parseFloat(item.chapter_number) : (existingLatestChapter + idx + 1);
        return {
          id: 'temp_' + Math.random().toString(36).substring(2, 9),
          title: item.title || `Chapter ${num}`,
          chapter_number: num,
          volume: item.volume || '',
          status: item.status === 'published' ? 'published' : 'draft',
          content: formatContentToHtml(item.content || ''),
          word_count: calcWordCount(item.content || '')
        };
      });

      setStagedChapters(prev => [...prev, ...newChapters]);
      setRawJson('');
    } catch (err: any) {
      window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'JSON tidak valid: ' + err.message, type: 'error' } }));
    }
  };

  const updateChapter = (id: string, field: keyof StagedChapter, value: any) => {
    setStagedChapters(prev => prev.map(ch => ch.id === id ? { ...ch, [field]: value } : ch));
  };

  const removeChapter = (id: string) => {
    setStagedChapters(prev => prev.filter(ch => ch.id !== id));
  };

  const submitBatch = async () => {
    if (stagedChapters.length === 0) return;
    window.dispatchEvent(new CustomEvent('show-confirm', {
      detail: {
        title: "Konfirmasi Impor",
        message: `Apakah Anda yakin ingin mengimpor ${stagedChapters.length} bab ke database?`,
        onConfirm: async () => {
          setIsUploading(true);
          setUploadProgress({ percent: 0, label: `Menyiapkan ${stagedChapters.length} bab...` });

          const CHUNK_SIZE = 50;
          const total = stagedChapters.length;
          let processed = 0;

          // Must sort chapters correctly before saving
          const sortedChapters = [...stagedChapters].sort((a, b) => a.chapter_number - b.chapter_number);

          try {
            for (let i = 0; i < total; i += CHUNK_SIZE) {
              const chunk = sortedChapters.slice(i, i + CHUNK_SIZE);
              setUploadProgress({ percent: Math.round((processed / total) * 100), label: `Mengirim bab ${i + 1} - ${Math.min(i + CHUNK_SIZE, total)} dari ${total}...` });

              const response = await fetch('/api/admin/chapters/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ novel_id: novel.id, chapters: chunk })
              });

              const result = (await response.json()) as { error?: string };
              if (!response.ok) throw new Error(result.error || 'Terjadi kesalahan saat mengunggah batch.');

              processed += chunk.length;
              setUploadProgress({ percent: Math.round((processed / total) * 100), label: `Mengirim bab...` });
            }

            setUploadProgress({ percent: 100, label: 'Berhasil! Mengalihkan ke halaman daftar bab...' });
            setTimeout(() => {
              window.location.href = backUrl;
            }, 800);
          } catch (err: any) {
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Gagal mengimpor batch: ' + err.message, type: 'error' } }));
            setIsUploading(false);
          }
        }
      }
    }));
  };

  const sortedStagedChapters = [...stagedChapters].sort((a, b) => a.chapter_number - b.chapter_number);
  const totalWords = sortedStagedChapters.reduce((acc, c) => acc + c.word_count, 0);

  return (
    <div className="flex-1 flex flex-col bg-white dark:bg-zinc-950 text-gray-900 dark:text-gray-100 font-sans min-h-screen">
      {/* Header */}
      <header className="w-full flex flex-col sm:flex-row sm:items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-zinc-800 gap-4">
        <div className="flex items-center gap-3">
          <a href={backUrl} className="p-2 rounded-md hover:bg-gray-100 dark:bg-zinc-800/0 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-400 transition" title="Kembali">
            <ArrowLeft className="w-5 h-5" />
          </a>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">Batch Chapter Input</h1>
              <span className="px-2 py-0.5 rounded text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/50">Admin Studio</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">Novel: <span className="font-medium text-gray-700 dark:text-zinc-300">{novel.title}</span> (Bab Terakhir: #{existingLatestChapter})</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {stagedChapters.length > 0 && (
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-md text-xs font-medium bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 border border-gray-200 dark:border-zinc-700">
              {stagedChapters.length} bab siap diimpor
            </span>
          )}
          <button 
            type="button" 
            onClick={submitBatch}
            disabled={stagedChapters.length === 0 || isUploading} 
            className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-300 dark:disabled:bg-zinc-800 disabled:text-gray-500 dark:disabled:text-zinc-600 text-white px-5 py-2 rounded-md text-sm font-semibold transition shadow-sm flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <Upload className="w-4 h-4" />
            <span>Simpan Semua Bab</span>
          </button>
        </div>
      </header>

      {/* Progress */}
      {isUploading && (
        <div className="bg-indigo-50 dark:bg-zinc-800 border-b border-indigo-100 dark:border-zinc-700 px-6 py-3">
          <div className="flex items-center justify-between text-xs font-medium text-indigo-900 dark:text-indigo-300 mb-1.5">
            <span>{uploadProgress.label}</span>
            <span>{uploadProgress.percent}%</span>
          </div>
          <div className="w-full bg-indigo-200 dark:bg-zinc-700 rounded-full h-2 overflow-hidden">
            <div className="bg-indigo-600 h-2 rounded-full transition-all duration-300" style={{ width: `${uploadProgress.percent}%` }}></div>
          </div>
        </div>
      )}

      {/* Main Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        
        {/* Inputs */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-lg shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-200 dark:border-zinc-800 bg-gray-50/50 dark:bg-zinc-900/50 px-4 pt-3">
            {[
              { id: 'files', icon: FolderUp, label: 'Multi-File Upload (.md / .txt)' },
              { id: 'text', icon: FileText, label: 'Paste Teks Massal' },
              { id: 'json', icon: Code, label: 'JSON Array Import' }
            ].map(tab => (
              <button 
                key={tab.id}
                type="button" 
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-2 transition ${activeTab === tab.id ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 dark:text-zinc-400 hover:text-gray-700 dark:hover:text-zinc-200'}`}
              >
                <tab.icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'files' && (
            <div className="p-6">
              <div 
                onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-indigo-500', 'bg-indigo-50/40'); }}
                onDragLeave={e => { e.preventDefault(); e.currentTarget.classList.remove('border-indigo-500', 'bg-indigo-50/40'); }}
                onDrop={e => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('border-indigo-500', 'bg-indigo-50/40');
                  handleDrop(e);
                }}
                className="border-2 border-dashed border-gray-300 dark:border-zinc-700 rounded-lg p-8 text-center hover:border-indigo-500 dark:hover:border-indigo-400 bg-gray-50/50 dark:bg-zinc-900/30 transition cursor-pointer flex flex-col items-center justify-center gap-3"
              >
                <div className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-zinc-200">Pilih atau seret berkas Markdown / Teks ke sini</p>
                </div>
                <input type="file" ref={fileInputRef} onChange={e => { if(e.target.files) processFiles(e.target.files); e.target.value=''; }} multiple accept=".md,.txt,.json" className="hidden" />
                <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-2 px-4 py-2 bg-white dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200 text-xs font-semibold rounded-md shadow-sm transition">
                  Pilih Berkas dari Komputer
                </button>
              </div>
            </div>
          )}

          {activeTab === 'text' && (
            <div className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gray-50 dark:bg-zinc-800/60 p-3 rounded-md border border-gray-200 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-gray-700 dark:text-zinc-300">Pola Delimiter Pemisah:</label>
                  <select value={delimiterPreset} onChange={e => setDelimiterPreset(e.target.value)} className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded px-2.5 py-1 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500">
                    <option value="markdown-heading">### Chapter / Bab [Nomor]: [Judul]</option>
                    <option value="triple-dash">--- (Garis Tiga)</option>
                    <option value="triple-equal">=== Chapter [Nomor] ===</option>
                    <option value="custom">Kustom (Regex)</option>
                  </select>
                </div>
                {delimiterPreset === 'custom' && (
                  <div className="w-full sm:w-auto">
                    <input type="text" value={customDelimiter} onChange={e => setCustomDelimiter(e.target.value)} placeholder="Contoh: === CHAPTER \d+ ===" className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded px-2.5 py-1 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500 w-full sm:w-64" />
                  </div>
                )}
              </div>
              <textarea 
                value={rawText} onChange={e => setRawText(e.target.value)}
                rows={8} placeholder="Tempelkan seluruh teks bab di sini..." 
                className="w-full bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-md p-3 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end">
                <button type="button" onClick={handleParseRawText} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md text-xs font-semibold transition shadow-sm flex items-center gap-2">
                  <Split className="w-3.5 h-3.5" />
                  <span>Pisahkan & Tambahkan ke Daftar</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'json' && (
            <div className="p-6 space-y-4">
              <textarea 
                value={rawJson} onChange={e => setRawJson(e.target.value)}
                rows={8} placeholder={`[\n  {\n    "chapter_number": 1,\n    "title": "Bab 1",\n    "content": "<p>Isi bab...</p>"\n  }\n]`} 
                className="w-full bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-md p-3 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end">
                <button type="button" onClick={handleParseJson} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md text-xs font-semibold transition shadow-sm flex items-center gap-2">
                  <Check className="w-3.5 h-3.5" />
                  <span>Muat Data JSON</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Staging Table */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-gray-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/70 dark:bg-zinc-800/40">
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <List className="w-4 h-4 text-indigo-500" />
                <span>Daftar Bab Siap Impor</span>
                <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 dark:bg-zinc-700 text-gray-700 dark:text-zinc-300">{stagedChapters.length}</span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                {stagedChapters.length > 0 ? `${stagedChapters.length} bab siap diimpor (Total ~${totalWords.toLocaleString()} kata).` : 'Belum ada bab yang dimuat. Gunakan metode input di atas.'}
              </p>
            </div>

            {stagedChapters.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <input type="text" value={globalVolume} onChange={e => setGlobalVolume(e.target.value)} placeholder="Set Volume..." className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded px-2 py-1 text-xs text-gray-900 dark:text-white w-28 focus:outline-none focus:border-indigo-500" />
                  <button type="button" onClick={() => setStagedChapters(prev => prev.map(c => ({...c, volume: globalVolume})))} className="px-2 py-1 bg-gray-100 hover:bg-gray-200 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-gray-700 dark:text-zinc-200 text-xs rounded transition">
                    Set Volume
                  </button>
                </div>
                <div className="flex items-center gap-1 border-l border-gray-200 dark:border-zinc-700 pl-2">
                  <button type="button" onClick={() => setStagedChapters(prev => prev.map(c => ({...c, status: 'published'})))} className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 text-xs rounded font-medium transition">
                    Semua Published
                  </button>
                  <button type="button" onClick={() => setStagedChapters(prev => prev.map(c => ({...c, status: 'draft'})))} className="px-2 py-1 bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 text-gray-700 dark:text-zinc-300 border border-gray-200 dark:border-zinc-700 text-xs rounded font-medium transition">
                    Semua Draft
                  </button>
                </div>
                <div className="flex items-center gap-1 border-l border-gray-200 dark:border-zinc-700 pl-2">
                  <input type="number" value={renumberStart} onChange={e => {
                    const parsed = parseFloat(e.target.value);
                    setRenumberStart(Number.isFinite(parsed) ? parsed : 1);
                  }} className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded px-2 py-1 text-xs text-gray-900 dark:text-white w-16 focus:outline-none focus:border-indigo-500" />
                  <button type="button" onClick={() => setStagedChapters(prev => {
                    const sorted = [...prev].sort((a,b) => a.chapter_number - b.chapter_number);
                    return sorted.map((c, i) => ({...c, chapter_number: renumberStart + i}));
                  })} className="px-2 py-1 bg-gray-100 hover:bg-gray-200 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-gray-700 dark:text-zinc-200 text-xs rounded transition">
                    Urutkan Nomor
                  </button>
                </div>
                <button type="button" onClick={() => { window.dispatchEvent(new CustomEvent('show-confirm', { detail: { title: 'Kosongkan Daftar', message: 'Kosongkan semua bab dari daftar impor?', onConfirm: () => setStagedChapters([]) } })); }} className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded transition ml-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-187.5">
              <thead>
                <tr className="bg-gray-50/50 dark:bg-zinc-800/50 border-b border-gray-200 dark:border-zinc-800 text-xs font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                  <th className="px-4 py-3 w-20">Ch #</th>
                  <th className="px-4 py-3">Judul Bab</th>
                  <th className="px-4 py-3 w-36">Volume</th>
                  <th className="px-4 py-3 w-28">Status</th>
                  <th className="px-4 py-3 w-24 text-right">Kata</th>
                  <th className="px-4 py-3 w-28 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-zinc-800 text-sm">
                {stagedChapters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500 dark:text-zinc-500">
                      <div className="flex flex-col items-center gap-2">
                        <Inbox className="w-8 h-8 text-gray-300 dark:text-zinc-700" />
                        <p className="text-xs">Belum ada bab yang siap diimpor.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  sortedStagedChapters.map((ch) => (
                    <tr key={ch.id} className="hover:bg-gray-50/50 dark:hover:bg-zinc-800/40 transition">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <input 
                          type="number" step="0.1" 
                          value={ch.chapter_number} 
                          onChange={e => {
                            const val = parseFloat(e.target.value);
                            updateChapter(ch.id, 'chapter_number', Number.isFinite(val) ? val : ch.chapter_number);
                          }}
                          className="bg-transparent border border-transparent hover:border-gray-300 dark:hover:border-zinc-700 focus:border-indigo-500 rounded px-1.5 py-0.5 w-16 text-xs font-mono font-semibold text-gray-900 dark:text-white"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input 
                          type="text" 
                          value={ch.title} 
                          onChange={e => updateChapter(ch.id, 'title', e.target.value)}
                          className="bg-transparent border border-transparent hover:border-gray-300 dark:hover:border-zinc-700 focus:border-indigo-500 rounded px-1.5 py-0.5 w-full text-xs font-medium text-gray-900 dark:text-white truncate"
                        />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <input 
                          type="text" 
                          value={ch.volume} placeholder="Vol..." 
                          onChange={e => updateChapter(ch.id, 'volume', e.target.value)}
                          className="bg-transparent border border-transparent hover:border-gray-300 dark:hover:border-zinc-700 focus:border-indigo-500 rounded px-1.5 py-0.5 w-28 text-xs text-gray-700 dark:text-zinc-300"
                        />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <select 
                          value={ch.status} 
                          onChange={e => updateChapter(ch.id, 'status', e.target.value)}
                          className="bg-transparent border border-gray-200 dark:border-zinc-700 rounded px-2 py-0.5 text-xs text-gray-800 dark:text-zinc-200"
                        >
                          <option value="draft">Draft</option>
                          <option value="published">Published</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-right text-xs font-mono text-gray-500 dark:text-zinc-400">
                        {ch.word_count.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => setPreviewChapter(ch)} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white transition">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => removeChapter(ch.id)} className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 dark:text-red-400 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewChapter && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setPreviewChapter(null)}></div>
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative w-full max-w-3xl rounded-xl bg-white dark:bg-zinc-900 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 p-6 flex flex-col max-h-[85vh]">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-zinc-800">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">{previewChapter.title}</h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                    Ch. {previewChapter.chapter_number} | Volume: {previewChapter.volume || '-'} | {previewChapter.word_count} kata | Status: {previewChapter.status.toUpperCase()}
                  </p>
                </div>
                <button type="button" onClick={() => setPreviewChapter(null)} className="p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-zinc-300">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div 
                className="mt-4 flex-1 overflow-y-auto font-serif text-sm leading-relaxed text-gray-800 dark:text-zinc-200 space-y-4 pr-2"
                dangerouslySetInnerHTML={{ __html: sanitizeChapterContent(previewChapter.content || '') || '<p class="text-gray-400 italic">Konten kosong</p>' }}
              ></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
