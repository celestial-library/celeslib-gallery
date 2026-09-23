-- Tambahkan chapter_id ke novel_votes
ALTER TABLE public.novel_votes
ADD COLUMN IF NOT EXISTS chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE;

-- Buat tabel vote_logs untuk mendeteksi spam
CREATE TABLE IF NOT EXISTS public.vote_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    novel_id UUID NOT NULL REFERENCES public.novels(id) ON DELETE CASCADE,
    chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE,
    action TEXT NOT NULL, -- 'voted' or 'unvoted'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vote_logs_user_id ON public.vote_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_vote_logs_created_at ON public.vote_logs(created_at);

-- Buat tabel vote_locks
CREATE TABLE IF NOT EXISTS public.vote_locks (
    user_id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    locked_until TIMESTAMP WITH TIME ZONE NOT NULL
);
