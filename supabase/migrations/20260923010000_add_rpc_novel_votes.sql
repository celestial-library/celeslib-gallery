ALTER TABLE public.novels
ADD COLUMN IF NOT EXISTS vote_count INT DEFAULT 0;

CREATE OR REPLACE FUNCTION public.increment_novel_vote(target_novel_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.novels
  SET vote_count = vote_count + 1
  WHERE id = target_novel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
