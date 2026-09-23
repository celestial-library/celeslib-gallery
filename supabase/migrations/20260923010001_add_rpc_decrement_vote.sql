CREATE OR REPLACE FUNCTION public.decrement_novel_vote(target_novel_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.novels
  SET vote_count = GREATEST(vote_count - 1, 0)
  WHERE id = target_novel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
