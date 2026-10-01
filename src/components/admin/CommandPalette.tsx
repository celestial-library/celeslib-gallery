import React, { useState, useEffect, useRef } from 'react';
import { Search, Book, Users, Loader2 } from 'lucide-react';

interface NovelResult {
  id: string;
  title: string;
  slug: string;
  cover_url: string;
  status: string;
}

interface UserResult {
  id: string;
  username: string;
  avatar_url: string;
  role: string;
}

interface SearchResults {
  novels: NovelResult[];
  users: UserResult[];
}

export default function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>({ novels: [], users: [] });
  const [isSearching, setIsSearching] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut Ctrl+K / Cmd+K to open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    // Listen for custom event from non-react parts of the app (like Astro sidebar search button)
    const handleOpenEvent = () => setIsOpen(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('openCommandPalette', handleOpenEvent);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('openCommandPalette', handleOpenEvent);
    };
  }, [isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      // Small timeout to ensure it focuses after transition
      setTimeout(() => inputRef.current?.focus(), 50);
    } else if (!isOpen) {
      setQuery('');
      setResults({ novels: [], users: [] });
    }
  }, [isOpen]);

  // Debounced Search
  useEffect(() => {
    if (!query.trim()) {
      setResults({ novels: [], users: [] });
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    
    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const data = (await res.json()) as SearchResults;
          setResults(data);
        }
      } catch (error) {
        console.error("Error searching:", error);
      } finally {
        setIsSearching(false);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [query]);

  if (!isOpen) return null;

  const hasResults = results.novels.length > 0 || results.users.length > 0;

  return (
    <div className="fixed inset-0 z-100 flex items-start justify-center pt-[10vh] sm:pt-[15vh]">
      {/* Backdrop overlay */}
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />
      
      {/* Modal Dialog */}
      <div className="relative w-full max-w-xl mx-4 bg-white dark:bg-zinc-900 rounded-lg shadow-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden flex flex-col max-h-[80vh] transition-all transform animate-in fade-in zoom-in-95 duration-200">
        
        {/* Search Input Area */}
        <div className="flex items-center px-4 py-4 border-b border-gray-100 dark:border-zinc-800 relative">
          <Search className="w-5 h-5 text-gray-400 dark:text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            className="flex-1 bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 text-lg px-4 outline-none w-full"
            placeholder="Search novels, users..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {isSearching && (
            <Loader2 className="w-5 h-5 text-indigo-500 animate-spin shrink-0" />
          )}
          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-gray-400 dark:text-zinc-500 bg-gray-100 dark:bg-zinc-800 px-2 py-1 rounded">
            ESC to close
          </span>
        </div>

        {/* Results Area */}
        <div className="overflow-y-auto flex-1 hide-scrollbar">
          {!query.trim() ? (
            <div className="py-14 text-center text-sm text-gray-500 dark:text-zinc-400">
              Start typing to search for novels or users across the platform.
            </div>
          ) : !isSearching && !hasResults ? (
            <div className="py-14 text-center text-sm text-gray-500 dark:text-zinc-400">
              No results found for "<span className="text-gray-900 dark:text-white font-medium">{query}</span>"
            </div>
          ) : (
            <div className="p-2">
              {/* Novels Group */}
              {results.novels.length > 0 && (
                <div className="mb-4">
                  <div className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                    Novels
                  </div>
                  <ul className="space-y-1">
                    {results.novels.map(novel => (
                      <li key={novel.id}>
                        <a 
                          href={`/admin/novels/edit?id=${novel.id}`}
                          className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 dark:hover:bg-zinc-800/80 transition-colors group"
                        >
                          <div className="w-8 h-8 rounded bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            {novel.cover_url ? (
                              <img decoding="async" src={novel.cover_url} alt={novel.title} className="w-full h-full object-cover rounded" />
                            ) : (
                              <Book className="w-4 h-4" />
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-medium text-gray-900 dark:text-zinc-100 truncate">{novel.title}</span>
                            <span className="text-xs text-gray-500 dark:text-zinc-400 truncate">{novel.slug} &middot; {novel.status}</span>
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Users Group */}
              {results.users.length > 0 && (
                <div>
                  <div className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
                    Users
                  </div>
                  <ul className="space-y-1">
                    {results.users.map(user => (
                      <li key={user.id}>
                        <a 
                          href={`/admin/users`}
                          className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 dark:hover:bg-zinc-800/80 transition-colors group"
                        >
                          <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                            {user.avatar_url ? (
                               <img decoding="async" src={user.avatar_url} alt={user.username} className="w-full h-full object-cover" />
                            ) : (
                               <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-zinc-500">
                                 <Users className="w-4 h-4" />
                               </div>
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-medium text-gray-900 dark:text-zinc-100 truncate">{user.username || 'No Name'}</span>
                            <span className="text-xs text-gray-500 dark:text-zinc-400 truncate">{user.role}</span>
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* Footer */}
        <div className="px-4 py-3 border-t border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950/50 flex items-center justify-between">
           <span className="text-xs text-gray-500 dark:text-zinc-400 flex items-center gap-1.5">
              <span className="bg-gray-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded shadow-sm text-gray-700 dark:text-zinc-300">↑</span>
              <span className="bg-gray-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded shadow-sm text-gray-700 dark:text-zinc-300">↓</span>
              to navigate
           </span>
           <span className="text-xs text-gray-500 dark:text-zinc-400 flex items-center gap-1.5">
              <span className="bg-gray-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded shadow-sm text-gray-700 dark:text-zinc-300">↵</span>
              to select
           </span>
        </div>
      </div>
    </div>
  );
}
