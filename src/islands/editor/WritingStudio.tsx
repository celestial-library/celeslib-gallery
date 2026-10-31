import { useState, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Link from '@tiptap/extension-link';
import {
  Bold, Italic, Underline as UnderlineIcon,
  AlignLeft, AlignCenter, AlignRight, Link as LinkIcon,
  AlertCircle, ChevronDown, Info
} from 'lucide-react';

interface Props {
  novel: {
    id: string;
    title: string;
    slug?: string;
  };
  initialData?: {
    id?: string;
    title: string;
    chapter_number: number | string;
    content: string;
    status?: 'draft' | 'published';
  };
  isEdit?: boolean;
  backUrl?: string;
}

export default function WritingStudio({
  novel,
  initialData = { title: '', chapter_number: 1, content: '', status: 'draft' },
  isEdit = false,
  backUrl = `/admin/novels/chapters?novel_id=${novel?.id}`
}: Props) {
  // state hooks
  const [title, setTitle] = useState(initialData.title);
  const [chapterNumber, setChapterNumber] = useState(initialData.chapter_number);
  const [content, setContent] = useState(initialData.content);
  const [errorMsg, setErrorMsg] = useState('');
  const [autosaveText, setAutosaveText] = useState('');
  const [showAutosave, setShowAutosave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitBtnType, setSubmitBtnType] = useState<'draft' | 'published' | null>(null);
  
  const [draftRecovery, setDraftRecovery] = useState<{timestamp: string, title: string, chapter_number: string|number, content: string} | null>(null);

  const draftStorageKey = `celeslib_draft_${novel?.id}_${initialData.id || 'new'}`;

  // Initial Content Normalizer
  const normalizeInitialContent = (raw: string) => {
    if (!raw) return '';
    if (raw.includes('<p>') || raw.includes('<p ') || raw.includes('<div>')) return raw;
    return raw
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .map(line => {
        if (line === '***' || line === '---') return '<hr>';
        return `<p>${line}</p>`;
      })
      .join('');
  };

  const initialHtml = normalizeInitialContent(initialData.content);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        horizontalRule: {}
      }),
      Placeholder.configure({
        placeholder: 'Start writing your chapter here...'
      }),
      CharacterCount.configure({ mode: 'textSize' }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({ openOnClick: false, HTMLAttributes: { class: 'text-indigo-600 underline cursor-pointer' } })
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class: 'focus:outline-none font-serif sm:font-sans text-lg tiptap min-h-115'
      }
    },
    onUpdate: ({ editor: ed }) => {
      setContent(ed.getHTML());
      triggerAutoSave(ed.getHTML());
    }
  });

  const titleRef = useRef(title);
  const chapterNumberRef = useRef(chapterNumber);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  useEffect(() => {
    chapterNumberRef.current = chapterNumber;
  }, [chapterNumber]);

  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(draftStorageKey);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed.content && parsed.content !== initialHtml && parsed.content.length > 30) {
          setDraftRecovery({
            timestamp: parsed.savedAt || 'beberapa saat lalu',
            title: parsed.title,
            chapter_number: parsed.chapter_number,
            content: parsed.content
          });
        }
      }
    } catch (e) {}
  }, []);

  const autosaveTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const triggerAutoSave = (currentContent: string) => {
    clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      const payload = {
        title: titleRef.current,
        chapter_number: chapterNumberRef.current,
        content: currentContent,
        savedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      };
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setAutosaveText(`Draft saved at ${payload.savedAt}`);
        setShowAutosave(true);
        setTimeout(() => setShowAutosave(false), 3000);
      } catch (e) {}
    }, 2000);
  };

  const restoreDraft = () => {
    if (draftRecovery) {
      if (draftRecovery.title) setTitle(draftRecovery.title);
      if (draftRecovery.chapter_number) setChapterNumber(draftRecovery.chapter_number);
      if (draftRecovery.content && editor) {
        editor.commands.setContent(draftRecovery.content);
        setContent(draftRecovery.content);
      }
      setDraftRecovery(null);
    }
  };

  const dismissDraft = () => {
    setDraftRecovery(null);
    localStorage.removeItem(draftStorageKey);
  };

  const handleAction = (action: string) => {
    if (!editor) return;
    switch (action) {
      case 'bold': editor.chain().focus().toggleBold().run(); break;
      case 'italic': editor.chain().focus().toggleItalic().run(); break;
      case 'underline': editor.chain().focus().toggleUnderline().run(); break;
      case 'align-left': editor.chain().focus().setTextAlign('left').run(); break;
      case 'align-center': editor.chain().focus().setTextAlign('center').run(); break;
      case 'align-right': editor.chain().focus().setTextAlign('right').run(); break;
      case 'link': 
        if (editor.isActive('link')) {
          editor.chain().focus().unsetLink().run();
        } else {
          const url = window.prompt('Masukkan URL:');
          if (url) editor.chain().focus().setLink({ href: url }).run();
        }
        break;
    }
  };

  const submitChapter = async (targetStatus: 'draft' | 'published') => {
    if (!title.trim()) {
      setErrorMsg('Title is required');
      return;
    }
    if (editor?.isEmpty) {
      setErrorMsg('Content cannot be empty');
      editor.commands.focus();
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    setSubmitBtnType(targetStatus);

    try {
      const formData = new FormData();
      if (novel?.id) formData.append('novel_id', novel.id);
      if (isEdit && initialData.id) formData.append('chapter_id', initialData.id);
      formData.append('status', targetStatus);
      formData.append('redirect_url', backUrl);
      formData.append('title', title);
      formData.append('chapter_number', chapterNumber.toString());
      formData.append('content', content);

      const method = isEdit ? 'PUT' : 'POST';

      const response = await fetch('/api/chapters', {
        method: method,
        body: formData
      });

      const result = await response.json() as { error?: string, redirect?: string };

      if (!response.ok) throw new Error(result.error || 'Server error');

      localStorage.removeItem(draftStorageKey);
      window.location.href = result.redirect || `/admin/novels/chapters?novel_id=${novel?.id}`;
    } catch (err: any) {
      setErrorMsg(err.message);
      setIsSubmitting(false);
      setSubmitBtnType(null);
    }
  };

  // Extract helper for toolbar buttons
  const ToolbarButton = ({ action, icon: Icon, isActive }: { action: string, icon: any, isActive: boolean }) => (
    <button 
      type="button" 
      onClick={() => handleAction(action)}
      className={`p-2 rounded-sm transition-colors ${isActive ? 'bg-gray-200 text-gray-900 dark:bg-slate-800 dark:text-zinc-100' : 'text-gray-800 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800'}`}
      title={action}
    >
      <Icon className="w-4 h-4" />
    </button>
  );

  return (
    <div id="writing-studio-container" className="flex-1 flex flex-col bg-white dark:bg-zinc-950 overflow-y-auto text-gray-900 dark:text-gray-100 font-sans transition-colors duration-300 min-h-screen relative">
      {draftRecovery && (
        <div className="bg-indigo-50 border-b border-indigo-100 px-6 py-3 flex items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2 text-indigo-700 font-medium">
            <Info className="w-4 h-4" />
            <span>Ditemukan draf bab tersimpan otomatis (<span className="font-bold">{draftRecovery.timestamp}</span>). Ingin memulihkannya?</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={restoreDraft} className="px-3 py-1.5 bg-indigo-600 text-white hover:bg-indigo-700 font-semibold rounded-sm shadow-sm transition">Pulihkan</button>
            <button type="button" onClick={dismissDraft} className="px-3 py-1.5 bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 font-medium rounded-sm transition shadow-sm">Abaikan</button>
          </div>
        </div>
      )}

      <header className="w-full flex flex-col sm:flex-row sm:items-center justify-between px-4 md:px-8 py-4 mb-6 border-b border-gray-100 dark:border-zinc-800/50">
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-sm font-medium text-gray-500 dark:text-zinc-500 mb-4 sm:mb-0">
          <span>Translator</span>
          <span className="text-gray-300 dark:text-zinc-700">/</span>
          <span>Admin</span>
          <span className="text-gray-300 dark:text-zinc-700">/</span>
          <span className="text-gray-900 dark:text-zinc-200">{novel?.title}</span>
        </nav>
        
        <div className="flex items-center space-x-3 shrink-0">
          <button type="button" className="px-4 py-2 text-sm font-semibold rounded border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors shadow-sm">
            Preview
          </button>
          <button type="button" onClick={() => submitChapter('draft')} disabled={isSubmitting} className="px-4 py-2 text-sm font-semibold rounded border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors shadow-sm">
            {isSubmitting && submitBtnType === 'draft' ? 'Saving...' : 'Save draft'}
          </button>
          
          <div className="inline-flex rounded shadow-sm">
            <button type="button" onClick={() => submitChapter('published')} disabled={isSubmitting} className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-l transition-colors border-r border-indigo-700 dark:border-indigo-600">
              {isSubmitting && submitBtnType === 'published' ? 'Saving...' : 'Publish'}
            </button>
            <button type="button" className="px-2 py-2 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-r transition-colors flex items-center justify-center">
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="w-full max-w-4xl mx-auto px-4 md:px-0 flex-1 flex flex-col">
        <main className="w-full flex-1 flex flex-col">
          <div className="flex-1 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <input 
                type="text" 
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  triggerAutoSave(content);
                }}
                required 
                placeholder="Chapter Title" 
                className="w-full bg-transparent text-4xl md:text-5xl font-black text-gray-900 dark:text-white placeholder-gray-300 dark:placeholder-zinc-700 outline-none border-none p-0 tracking-tight leading-tight focus:ring-0" 
              />
              
              <div className="flex items-center shrink-0">
                <span className="text-gray-500 dark:text-zinc-500 font-bold text-lg md:text-xl mr-2">Ch.</span>
                <input 
                  type="number" 
                  step="0.1" 
                  value={chapterNumber}
                  onChange={(e) => {
                    setChapterNumber(e.target.value);
                    triggerAutoSave(content);
                  }}
                  required 
                  placeholder="0"
                  className="w-16 md:w-20 bg-transparent text-2xl md:text-3xl font-bold text-gray-900 dark:text-white outline-none border-none focus:ring-0 p-0 text-center [&::-webkit-inner-spin-button]:appearance-none" 
                />
              </div>
            </div>

            {editor && (
              <>
                <div className="relative z-10 flex flex-wrap items-center gap-1.5 py-2 w-full text-sm text-gray-600 dark:text-zinc-400 mb-2">
                  <ToolbarButton action="bold" icon={Bold} isActive={editor.isActive('bold')} />
                  <ToolbarButton action="italic" icon={Italic} isActive={editor.isActive('italic')} />
                  <ToolbarButton action="underline" icon={UnderlineIcon} isActive={editor.isActive('underline')} />
                  <ToolbarButton action="align-left" icon={AlignLeft} isActive={editor.isActive({ textAlign: 'left' })} />
                  <ToolbarButton action="align-center" icon={AlignCenter} isActive={editor.isActive({ textAlign: 'center' })} />
                  <ToolbarButton action="align-right" icon={AlignRight} isActive={editor.isActive({ textAlign: 'right' })} />
                  <ToolbarButton action="link" icon={LinkIcon} isActive={editor.isActive('link')} />
                </div>

                <div className="relative bg-transparent border-none p-8 text-base leading-relaxed text-gray-800 dark:text-zinc-300 font-normal space-y-4 flex-1 cursor-text transition-colors duration-300">
                  <EditorContent editor={editor} className="pb-10" />
                  
                  <div className={`absolute bottom-6 right-6 flex items-center gap-2 px-3 py-1.5 rounded-sm bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-sm text-xs font-medium text-gray-600 dark:text-zinc-400 transition-opacity duration-300 pointer-events-none z-10 ${showAutosave ? 'opacity-100' : 'opacity-0'}`}>
                    <span className="w-1.5 h-1.5 rounded-sm bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
                    <span>{autosaveText}</span>
                  </div>
                </div>

                <BubbleMenu editor={editor} className="flex items-center space-x-1 bg-gray-900 dark:bg-black border border-gray-700 dark:border-zinc-800 px-2 py-1.5 rounded-sm shadow-xl z-30">
                  <button type="button" onClick={() => handleAction('bold')} className={`px-2.5 py-1 text-sm font-bold rounded transition-colors ${editor.isActive('bold') ? 'text-white bg-gray-700 dark:bg-zinc-800' : 'text-gray-200 hover:text-white hover:bg-gray-700 dark:hover:bg-zinc-800'}`}>B</button>
                  <button type="button" onClick={() => handleAction('italic')} className={`px-2.5 py-1 text-sm italic rounded transition-colors ${editor.isActive('italic') ? 'text-white bg-gray-700 dark:bg-zinc-800' : 'text-gray-200 hover:text-white hover:bg-gray-700 dark:hover:bg-zinc-800'}`}>I</button>
                  <button type="button" onClick={() => handleAction('underline')} className={`px-2.5 py-1 text-sm font-medium underline rounded transition-colors ${editor.isActive('underline') ? 'text-white bg-gray-700 dark:bg-zinc-800' : 'text-gray-200 hover:text-white hover:bg-gray-700 dark:hover:bg-zinc-800'}`}>U</button>
                </BubbleMenu>
              </>
            )}

            {errorMsg && (
              <div className="mt-4 p-4 rounded-sm bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400 text-sm font-medium flex items-center gap-3">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
