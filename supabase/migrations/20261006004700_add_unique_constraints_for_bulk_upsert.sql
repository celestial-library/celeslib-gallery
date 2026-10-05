ALTER TABLE public.chapters ADD CONSTRAINT chapters_novel_id_chapter_number_key UNIQUE (novel_id, chapter_number);
ALTER TABLE public.translator_notes ADD CONSTRAINT translator_notes_chapter_id_ref_id_key UNIQUE (chapter_id, ref_id);
