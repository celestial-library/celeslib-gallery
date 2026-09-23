-- Add premium columns to profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ NULL;

-- Create novel_votes table
CREATE TABLE IF NOT EXISTS public.novel_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    novel_id UUID NOT NULL REFERENCES public.novels(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indices for fast lookups on votes
CREATE INDEX IF NOT EXISTS idx_novel_votes_user_id ON public.novel_votes(user_id);
CREATE INDEX IF NOT EXISTS idx_novel_votes_created_at ON public.novel_votes(created_at);
CREATE INDEX IF NOT EXISTS idx_novel_votes_novel_id ON public.novel_votes(novel_id);

-- Enable RLS for novel_votes
ALTER TABLE public.novel_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own votes" 
ON public.novel_votes FOR INSERT 
TO authenticated 
WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Anyone can view votes" 
ON public.novel_votes FOR SELECT 
USING (true);

-- Create transactions table
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount INT NOT NULL,
    status TEXT NOT NULL,
    gateway_ref TEXT,
    type TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS for transactions
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own transactions" 
ON public.transactions FOR SELECT 
TO authenticated 
USING (auth.uid()::text = user_id);

-- Create chapter_highlights table
CREATE TABLE IF NOT EXISTS public.chapter_highlights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
    paragraph_id TEXT NOT NULL,
    start_offset INT NOT NULL,
    end_offset INT NOT NULL,
    color TEXT NOT NULL,
    text_content TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS for chapter_highlights
ALTER TABLE public.chapter_highlights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own highlights" 
ON public.chapter_highlights FOR ALL 
TO authenticated 
USING (auth.uid()::text = user_id) 
WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Admin has full access to highlights"
ON public.chapter_highlights FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()::text AND profiles.role = 'admin'
  )
);
