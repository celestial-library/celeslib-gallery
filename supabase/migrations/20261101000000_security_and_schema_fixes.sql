-- Migration: 20261101000000_security_and_schema_fixes.sql
-- Description: Unified security hardening, schema alignment, RLS lock-down, RPC search_path fixes, and latest_chapter_id

-- ====================================================================
-- 1. RPC Functions & search_path Fixes (Without breaking novel_daily_views or set_novel_tags)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.increment_views(novel_id UUID)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.novels SET views = COALESCE(views, 0) + 1 WHERE id = novel_id;
  INSERT INTO public.novel_daily_views (novel_id, view_date, view_count)
  VALUES (novel_id, CURRENT_DATE, 1)
  ON CONFLICT (novel_id, view_date)
  DO UPDATE SET view_count = public.novel_daily_views.view_count + 1;
$$;

CREATE OR REPLACE FUNCTION public.get_popular_novels_weekly()
RETURNS TABLE(novel_id uuid, total_views bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT novel_id, SUM(view_count) as total_views FROM public.novel_daily_views
  WHERE view_date >= CURRENT_DATE - 7 GROUP BY novel_id ORDER BY total_views DESC LIMIT 12;
$$;

CREATE OR REPLACE FUNCTION public.get_popular_novels_monthly()
RETURNS TABLE(novel_id uuid, total_views bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT novel_id, SUM(view_count) as total_views FROM public.novel_daily_views
  WHERE view_date >= CURRENT_DATE - 30 GROUP BY novel_id ORDER BY total_views DESC LIMIT 12;
$$;

CREATE OR REPLACE FUNCTION public.increment_novel_vote(target_novel_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.novels
  SET vote_count = COALESCE(vote_count, 0) + 1
  WHERE id = target_novel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.decrement_novel_vote(target_novel_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.novels
  SET vote_count = GREATEST(COALESCE(vote_count, 0) - 1, 0)
  WHERE id = target_novel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Set search_path on set_novel_tags without overwriting live body (keeps slug logic intact)
ALTER FUNCTION public.set_novel_tags(UUID, TEXT[]) SET search_path = public;

-- Revoke execute from public/anon/authenticated and grant exclusively to service_role
REVOKE EXECUTE ON FUNCTION public.set_novel_tags(UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_novel_tags(UUID, TEXT[]) TO service_role;

REVOKE EXECUTE ON FUNCTION public.increment_views(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_views(UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.increment_novel_vote(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.decrement_novel_vote(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_novel_vote(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.decrement_novel_vote(UUID) TO service_role;

-- ====================================================================
-- 2. Schema Alignment & Voting Table Security
-- ====================================================================
DROP POLICY IF EXISTS "Anyone can view votes" ON public.novel_votes;
DROP POLICY IF EXISTS "Users can insert their own votes" ON public.novel_votes;
DROP POLICY IF EXISTS "Users can view own votes" ON public.novel_votes;
DROP POLICY IF EXISTS "Users can read own vote logs" ON public.vote_logs;
DROP POLICY IF EXISTS "Users can read own vote locks" ON public.vote_locks;

REVOKE ALL ON TABLE public.novel_votes, public.vote_logs, public.vote_locks FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.novel_votes, public.vote_logs, public.vote_locks TO service_role;

ALTER TABLE public.novel_votes ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.novel_votes ADD COLUMN IF NOT EXISTS ip_address TEXT;

ALTER TABLE public.vote_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_logs ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.vote_logs ADD COLUMN IF NOT EXISTS ip_address TEXT;
CREATE INDEX IF NOT EXISTS idx_vote_logs_ip_address ON public.vote_logs(ip_address);

ALTER TABLE public.vote_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_locks DROP CONSTRAINT IF EXISTS vote_locks_pkey;
ALTER TABLE public.vote_locks ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
UPDATE public.vote_locks SET id = gen_random_uuid() WHERE id IS NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'vote_locks_pkey'
  ) THEN
    ALTER TABLE public.vote_locks ADD PRIMARY KEY (id);
  END IF;
END $$;

ALTER TABLE public.vote_locks ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.vote_locks ADD COLUMN IF NOT EXISTS ip_address TEXT;
CREATE INDEX IF NOT EXISTS idx_vote_locks_user_id ON public.vote_locks(user_id);
CREATE INDEX IF NOT EXISTS idx_vote_locks_ip_address ON public.vote_locks(ip_address);

-- Clean up duplicate votes before building unique indexes
DELETE FROM public.novel_votes a USING public.novel_votes b
WHERE a.id > b.id
  AND a.novel_id = b.novel_id
  AND COALESCE(a.chapter_id::text, '') = COALESCE(b.chapter_id::text, '')
  AND (
    (a.user_id IS NOT NULL AND a.user_id = b.user_id)
    OR (a.user_id IS NULL AND b.user_id IS NULL AND a.ip_address IS NOT NULL AND a.ip_address = b.ip_address)
  );

DROP INDEX IF EXISTS public.idx_novel_votes_user_novel_chapter;
DROP INDEX IF EXISTS public.idx_novel_votes_ip_novel_chapter;

CREATE UNIQUE INDEX IF NOT EXISTS idx_novel_votes_unique_user_novel
  ON public.novel_votes (user_id, novel_id)
  WHERE user_id IS NOT NULL AND chapter_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_novel_votes_unique_user_chapter
  ON public.novel_votes (user_id, novel_id, chapter_id)
  WHERE user_id IS NOT NULL AND chapter_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_novel_votes_unique_ip_novel
  ON public.novel_votes (ip_address, novel_id)
  WHERE user_id IS NULL AND ip_address IS NOT NULL AND chapter_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_novel_votes_unique_ip_chapter
  ON public.novel_votes (ip_address, novel_id, chapter_id)
  WHERE user_id IS NULL AND ip_address IS NOT NULL AND chapter_id IS NOT NULL;

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_chapter_highlights_chapter_user ON public.chapter_highlights(chapter_id, user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_gateway_ref ON public.transactions(gateway_ref);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_novel_votes_chapter_id ON public.novel_votes(chapter_id);

-- ====================================================================
-- 3. latest_chapter_id & vw_novels_search View
-- ====================================================================
ALTER TABLE public.novels ADD COLUMN IF NOT EXISTS latest_chapter_id UUID;
ALTER TABLE public.novels DROP CONSTRAINT IF EXISTS novels_latest_chapter_id_fkey;

UPDATE public.novels n
SET latest_chapter_id = (
  SELECT c.id 
  FROM public.chapters c 
  WHERE c.novel_id = n.id AND c.status = 'published' 
  ORDER BY c.chapter_number DESC 
  LIMIT 1
);

CREATE INDEX IF NOT EXISTS idx_novels_latest_chapter_id ON public.novels(latest_chapter_id);

CREATE OR REPLACE FUNCTION public.sync_novel_chapter_stats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_novel_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_novel_id := OLD.novel_id;
  ELSE
    target_novel_id := NEW.novel_id;
  END IF;

  UPDATE public.novels
  SET 
    chapter_count = COALESCE((SELECT COUNT(*) FROM public.chapters WHERE novel_id = target_novel_id AND status = 'published'), 0),
    latest_chapter_number = COALESCE((SELECT MAX(chapter_number) FROM public.chapters WHERE novel_id = target_novel_id AND status = 'published'), 0),
    latest_chapter_id = (SELECT c.id FROM public.chapters c WHERE c.novel_id = target_novel_id AND c.status = 'published' ORDER BY c.chapter_number DESC LIMIT 1),
    updated_at = now()
  WHERE id = target_novel_id;

  IF TG_OP = 'UPDATE' AND OLD.novel_id IS DISTINCT FROM NEW.novel_id THEN
    UPDATE public.novels
    SET 
      chapter_count = COALESCE((SELECT COUNT(*) FROM public.chapters WHERE novel_id = OLD.novel_id AND status = 'published'), 0),
      latest_chapter_number = COALESCE((SELECT MAX(chapter_number) FROM public.chapters WHERE novel_id = OLD.novel_id AND status = 'published'), 0),
      latest_chapter_id = (SELECT c.id FROM public.chapters c WHERE c.novel_id = OLD.novel_id AND c.status = 'published' ORDER BY c.chapter_number DESC LIMIT 1),
      updated_at = now()
    WHERE id = OLD.novel_id;
  END IF;

  RETURN NULL;
END;
$$;

NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE VIEW public.vw_novels_search 
WITH (security_invoker = true) AS
SELECT 
    n.id,
    n.title,
    n.slug,
    n.cover_url,
    n.banner_url,
    n.status,
    n.description,
    n.views,
    n.chapter_count,
    n.latest_chapter_number,
    n.updated_at,
    n.author_id,
    n.author_name_override,
    COALESCE(
        (SELECT array_agg(t.name) 
         FROM novel_tags nt 
         JOIN tags t ON t.id = nt.tag_id 
         WHERE nt.novel_id = n.id), 
        '{}'::text[]
    ) AS tags,
    (SELECT count(*) 
     FROM user_library ul 
     WHERE ul.novel_id = n.id) AS saves_count,
    n.latest_chapter_id
FROM public.novels n;

-- ====================================================================
-- 4. Secure user_library (Column-level Grant Without Exposing user_id)
-- ====================================================================
ALTER TABLE public.user_library ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read user_library counts" ON public.user_library;
CREATE POLICY "Public can read user_library counts" ON public.user_library FOR SELECT USING (true);

REVOKE ALL ON TABLE public.user_library FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, novel_id, created_at) ON TABLE public.user_library TO anon, authenticated;
GRANT ALL ON TABLE public.user_library TO service_role;

-- ====================================================================
-- 5. Revoke Mutations across Public Schema & Secure Application Tables
-- ====================================================================
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Public can read comments" ON public.comments;
DROP POLICY IF EXISTS "Public can read comment likes" ON public.comment_likes;
REVOKE ALL ON TABLE public.comments, public.comment_likes, public.reports, public.transactions, public.chapter_highlights, public.reading_history, public.novel_daily_views FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.comments, public.comment_likes, public.reports, public.transactions, public.chapter_highlights, public.reading_history, public.novel_daily_views TO service_role;
