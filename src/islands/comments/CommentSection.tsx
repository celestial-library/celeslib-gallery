import { useState, useEffect } from 'react';
import { Send, ChevronDown } from 'lucide-react';
import { timeAgo } from '../../lib/date';
import type { Comment } from '../../lib/types';

interface CommentSectionProps {
  initialComments: Comment[];
  userId?: string | null;
  novelId?: string;
  chapterId?: string;
  emptyMessage?: string;
}

export default function CommentSection({
  initialComments,
  userId,
  novelId,
  chapterId,
  emptyMessage = 'Be the first to comment!'
}: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>(initialComments || []);
  const [isLoadingComments, setIsLoadingComments] = useState<boolean>(!initialComments || initialComments.length === 0);
  const [currentUserId, setCurrentUserId] = useState<string | null>(userId || null);
  const [newComment, setNewComment] = useState('');

  useEffect(() => {
    if (!initialComments || initialComments.length === 0) {
      setIsLoadingComments(true);
      refreshComments().finally(() => setIsLoadingComments(false));
    }
  }, [novelId, chapterId]);
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});
  const [replyOpen, setReplyOpen] = useState<{ [key: string]: boolean }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sinkronkan currentUserId dengan client-side Clerk
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const checkClerkUser = () => {
        const clerkUser = (window as any).Clerk?.user;
        if (clerkUser?.id) {
          setCurrentUserId(clerkUser.id);
        } else if ((window as any).Clerk && !clerkUser && !userId) {
          setCurrentUserId(null);
        }
      };

      checkClerkUser();

      let unsubscribe: any = null;
      if ((window as any).Clerk?.addListener) {
        unsubscribe = (window as any).Clerk.addListener(() => checkClerkUser());
      }

      return () => {
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
      };
    }
  }, [userId]);

  const topLevelComments = comments.filter((c) => !c.parent_id);
  const getReplies = (parentId: string) =>
    comments
      .filter((c) => c.parent_id === parentId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const handleLogin = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open-login-modal'));
    }
  };

  const showToast = (message: string, type: 'error' | 'success' = 'error') => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('show-toast', { detail: { message, type } }));
    }
  };

  const refreshComments = async () => {
    try {
      const url = new URL('/api/comments/list', window.location.origin);
      if (novelId) url.searchParams.append('novel_id', novelId);
      if (chapterId) url.searchParams.append('chapter_id', chapterId);

      const res = await fetch(url.toString());
      if (res.ok) {
        const result = (await res.json()) as { error?: string; data?: any };
        setComments(result.data || []);
      }
    } catch (e) {
      console.error('Failed to refresh comments', e);
    }
  };

  const postAction = async (payload: any) => {
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await refreshComments();
        return true;
      } else if (res.status === 429) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(data?.error || 'Tunggu sebentar sebelum berkomentar lagi.');
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(data?.error || 'Gagal memproses tindakan.');
      }
    } catch (e) {
      console.error("API Fetch Error:", e);
      showToast('Terjadi kesalahan jaringan.');
    }
    return false;
  };

  const handleAddComment = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    if (!currentUserId) {
      handleLogin();
      return;
    }

    setIsSubmitting(true);
    const success = await postAction({
      action: 'add_comment',
      content: newComment.trim(),
      novel_id: novelId,
      chapter_id: chapterId
    });
    if (success) {
      setNewComment('');
      showToast('Komentar berhasil dikirim!', 'success');
    }
    setIsSubmitting(false);
  };

  const handleReply = async (e: React.SyntheticEvent<HTMLFormElement>, parentId: string) => {
    e.preventDefault();
    const text = replyText[parentId]?.trim();
    if (!text || isSubmitting) return;

    if (!currentUserId) {
      handleLogin();
      return;
    }

    setIsSubmitting(true);
    const success = await postAction({
      action: 'add_comment',
      content: text,
      parent_id: parentId,
      novel_id: novelId,
      chapter_id: chapterId
    });
    if (success) {
      setReplyText((prev) => ({ ...prev, [parentId]: '' }));
      setReplyOpen((prev) => ({ ...prev, [parentId]: false }));
      showToast('Balasan berhasil dikirim!', 'success');
    }
    setIsSubmitting(false);
  };

  const handleDelete = async (commentId: string) => {
    window.dispatchEvent(new CustomEvent('show-confirm', {
      detail: {
        title: "Hapus Komentar",
        message: "Apakah Anda yakin ingin menghapus komentar ini?",
        onConfirm: async () => {
          const success = await postAction({ action: 'delete_comment', comment_id: commentId });
          if (success) {
            showToast('Komentar berhasil dihapus.', 'success');
          }
        }
      }
    }));
  };

  const handleToggleLike = async (commentId: string, isCurrentlyLiked: boolean) => {
    if (!currentUserId) {
      handleLogin();
      return;
    }
    
    // Optimistic UI update
    setComments(prev => prev.map(c => {
      if (c.id === commentId) {
        let likes = c.comment_likes || [];
        if (isCurrentlyLiked) {
          likes = likes.filter(like => like.user_id !== currentUserId);
        } else {
          likes = [...likes, { id: Math.random().toString(), user_id: currentUserId }];
        }
        const currentCount = typeof c.likes_count === 'number' ? c.likes_count : (c.comment_likes?.length || 0);
        const nextCount = Math.max(0, currentCount + (isCurrentlyLiked ? -1 : 1));
        return {
          ...c,
          comment_likes: likes,
          liked_by_me: !isCurrentlyLiked,
          likes_count: nextCount
        };
      }
      return c;
    }));

    const success = await postAction({ action: 'toggle_like', comment_id: commentId });
    if (!success) {
      await refreshComments();
    }
  };

  const toggleReplyForm = (commentId: string) => {
    if (!currentUserId) {
      handleLogin();
      return;
    }
    setReplyOpen(prev => ({ ...prev, [commentId]: !prev[commentId] }));
  };
  return (
    <div id="comments" data-novel-id={novelId || ''} data-chapter-id={chapterId || ''}>
      <h2 className="text-xl md:text-2xl font-black text-black dark:text-white mb-4 transition-colors">
        Comments ({comments.length})
      </h2>

      {/* Form Komentar */}
      <form onSubmit={handleAddComment} className="mb-8" data-logged-in={!!currentUserId ? 'true' : 'false'}>
        <div className={`bg-zinc-100 dark:bg-black border border-black/10 dark:border-white/10 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 rounded-md overflow-hidden transition-all duration-200 ${isSubmitting ? 'opacity-50 pointer-events-none' : ''}`}>
          <textarea 
            required={!!currentUserId} 
            rows={3} 
            placeholder={currentUserId ? "Tulis komentar..." : "Silakan login untuk menulis komentar..."} 
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            className="w-full bg-transparent text-black dark:text-white p-4 focus:outline-none text-sm resize-none placeholder-zinc-400 dark:placeholder-zinc-500 transition-colors"
          ></textarea>
          <div className="flex items-center justify-end p-3 bg-zinc-200/50 dark:bg-zinc-900 border-t border-black/10 dark:border-white/10 transition-colors">
            {currentUserId ? (
              <button type="submit" disabled={isSubmitting} className="bg-indigo-600 text-white px-8 py-2 rounded-md text-xs font-bold hover:bg-indigo-500 transition shadow-lg shadow-indigo-600/20">Kirim</button>
            ) : (
              <button type="button" onClick={handleLogin} className="bg-indigo-600 text-white px-8 py-2 rounded-md text-xs font-bold hover:bg-indigo-500 transition shadow-lg shadow-indigo-600/20">Log In</button>
            )}
          </div>
        </div>
      </form>

      {/* Daftar Komentar */}
      <div className="space-y-6 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
        {topLevelComments.length > 0 ? (
          topLevelComments.map((comment) => {
            const isLiked = typeof comment.liked_by_me === 'boolean'
              ? comment.liked_by_me
              : comment.comment_likes?.some((like) => like.user_id === currentUserId);
            const likeCount = typeof comment.likes_count === 'number'
              ? comment.likes_count
              : (comment.comment_likes?.length || 0);
            const isMyComment = typeof comment.is_my_comment === 'boolean'
              ? comment.is_my_comment
              : (!!currentUserId && currentUserId === comment.user_id);
            const replies = getReplies(comment.id);
            const profile = Array.isArray(comment.profiles) ? comment.profiles[0] : comment.profiles;
            const username = profile?.username || "Anonim";
            const avatarUrl = profile?.avatar_url;

            return (
              <div key={comment.id} className="flex flex-col gap-2">
                <div className="flex gap-3">
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0 overflow-hidden shadow-sm transition-colors mt-1">
                    {avatarUrl ? (
                      <img decoding="async" src={avatarUrl} className="w-full h-full object-cover" loading="lazy" alt="Avatar" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase transition-colors">
                          {username.charAt(0) || "U"}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {/* Bubble Komentar */}
                    <div className="inline-block bg-zinc-100 dark:bg-zinc-900 rounded-2xl px-4 py-2.5 transition-colors">
                      <h4 className="font-bold text-sm text-black dark:text-zinc-300 transition-colors mb-0.5">
                        {username}
                      </h4>
                      <p className="text-sm text-zinc-800 dark:text-zinc-100 whitespace-pre-wrap leading-snug transition-colors">
                        {comment.content}
                      </p>
                    </div>
                    {/* Actions */}
                    <div className="flex items-center gap-4 px-3 mt-1">
                      <span className="text-xs font-medium text-zinc-500 transition-colors">
                        {timeAgo(comment.created_at)}
                      </span>
                      <button 
                        type="button" 
                        onClick={() => handleToggleLike(comment.id, !!isLiked)}
                        className={`text-xs font-bold transition-colors ${isLiked ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500 hover:text-black dark:hover:text-white'}`}
                      >
                        Like {likeCount > 0 && `(${likeCount})`}
                      </button>
                      <button 
                        type="button" 
                        onClick={() => toggleReplyForm(comment.id)}
                        className="text-xs font-bold text-zinc-500 hover:text-black dark:hover:text-white transition-colors"
                      >
                        Reply
                      </button>
                      {isMyComment && (
                        <button 
                          type="button" 
                          onClick={() => handleDelete(comment.id)}
                          className="text-xs font-bold text-red-500 hover:text-red-600 transition-colors"
                        >
                          Hapus
                        </button>
                      )}
                    </div>

                    {/* Form Balasan */}
                    {currentUserId && replyOpen[comment.id] && (
                      <form onSubmit={(e) => handleReply(e, comment.id)} className={`mt-2 max-w-xl w-full ${isSubmitting ? 'opacity-50 pointer-events-none' : ''}`}>
                        <div className="flex gap-2 items-start">
                          <div className="flex-1 bg-zinc-100 dark:bg-zinc-700 rounded-2xl py-2 px-3 focus-within:ring-1 focus-within:ring-zinc-300 dark:focus-within:ring-zinc-600 transition-colors">
                            <input 
                              type="text" 
                              required 
                              placeholder="Tulis balasan..." 
                              value={replyText[comment.id] || ''}
                              onChange={(e) => setReplyText(prev => ({ ...prev, [comment.id]: e.target.value }))}
                              autoFocus
                              className="w-full bg-transparent border-none focus:outline-none text-[13.5px] text-black dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-400 mb-2" 
                            />
                            <div className="flex items-center justify-end">
                              <button type="submit" disabled={isSubmitting} className="text-blue-600 dark:text-blue-500 hover:text-blue-700 dark:hover:text-blue-400 transition-colors p-1 flex items-center justify-center shrink-0">
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                </div>

                {/* Balasan */}
                {replies.length > 0 && (
                  <details className="group pl-12 mt-1" open>
                    <summary className="flex items-center gap-1.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-xs font-bold text-zinc-500 hover:text-black dark:hover:text-white transition-colors mb-3 select-none">
                      <ChevronDown className="w-3.5 h-3.5 group-open:rotate-180 transition-transform" />
                      <span className="group-open:hidden">Lihat {replies.length} balasan</span>
                      <span className="hidden group-open:inline">Sembunyikan balasan</span>
                    </summary>
                    <div className="flex flex-col gap-2">
                      {replies.map((reply) => {
                        const replyIsLiked = typeof reply.liked_by_me === 'boolean'
                          ? reply.liked_by_me
                          : reply.comment_likes?.some((like) => like.user_id === currentUserId);
                        const replyLikeCount = typeof reply.likes_count === 'number'
                          ? reply.likes_count
                          : (reply.comment_likes?.length || 0);
                        const replyIsMyComment = typeof reply.is_my_comment === 'boolean'
                          ? reply.is_my_comment
                          : (!!currentUserId && currentUserId === reply.user_id);
                        const replyProfile = Array.isArray(reply.profiles) ? reply.profiles[0] : reply.profiles;
                        const replyUsername = replyProfile?.username || "Anonim";
                        const replyAvatarUrl = replyProfile?.avatar_url;

                        return (
                          <div key={reply.id} className="flex gap-2">
                            <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0 overflow-hidden shadow-sm transition-colors mt-1">
                              {replyAvatarUrl ? (
                                <img decoding="async" src={replyAvatarUrl} className="w-full h-full object-cover" loading="lazy" alt="Avatar" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase transition-colors">
                                    {replyUsername.charAt(0) || "U"}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="inline-block bg-zinc-100 dark:bg-zinc-900 rounded-2xl px-4 py-2 transition-colors">
                                <h4 className="font-bold text-xs text-black dark:text-zinc-300 transition-colors mb-0.5">
                                  {replyUsername}
                                </h4>
                                <p className="text-sm text-zinc-800 dark:text-zinc-100 whitespace-pre-wrap leading-snug transition-colors">
                                  {reply.content}
                                </p>
                              </div>
                              <div className="flex items-center gap-4 px-3 mt-1">
                                <span className="text-xs font-medium text-zinc-500 transition-colors">
                                  {timeAgo(reply.created_at)}
                                </span>
                                <button 
                                  type="button" 
                                  onClick={() => handleToggleLike(reply.id, !!replyIsLiked)}
                                  className={`text-xs font-bold transition-colors ${replyIsLiked ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-500 hover:text-black dark:hover:text-white'}`}
                                >
                                  Like {replyLikeCount > 0 && `(${replyLikeCount})`}
                                </button>
                                <button 
                                  type="button" 
                                  onClick={() => toggleReplyForm(comment.id)}
                                  className="text-xs font-bold text-zinc-500 hover:text-black dark:hover:text-white transition-colors"
                                >
                                  Reply
                                </button>
                                {replyIsMyComment && (
                                  <button 
                                    type="button" 
                                    onClick={() => handleDelete(reply.id)}
                                    className="text-xs font-bold text-red-500 hover:text-red-600 transition-colors"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}
              </div>
            );
          })
        ) : isLoadingComments ? (
          <div className="text-center py-10 border border-dashed border-black/10 dark:border-white/5 rounded-md transition-colors">
            <p className="text-zinc-500 dark:text-zinc-600 text-sm font-medium transition-colors">Memuat komentar...</p>
          </div>
        ) : (
          <div className="text-center py-10 border border-dashed border-black/10 dark:border-white/5 rounded-md transition-colors">
            <p className="text-zinc-500 dark:text-zinc-600 text-sm font-medium transition-colors">{emptyMessage}</p>
          </div>
        )}
        {comments.length > 0 && (
          <div className="pt-6 pb-2 flex items-center justify-center gap-3 opacity-50">
            <div className="h-px bg-zinc-400 dark:bg-zinc-600 flex-1"></div>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Akhir Komentar</span>
            <div className="h-px bg-zinc-400 dark:bg-zinc-600 flex-1"></div>
          </div>
        )}
      </div>
    </div>
  );
}
