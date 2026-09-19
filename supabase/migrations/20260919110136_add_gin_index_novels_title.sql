-- Aktifkan ekstensi pg_trgm (trigram) jika belum aktif.
-- Ekstensi ini memungkinkan GIN index bekerja untuk pola ILIKE '%...%'.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Buat GIN index pada kolom title tabel novels menggunakan operator trigram.
CREATE INDEX IF NOT EXISTS idx_novels_title_gin_trgm
ON novels USING GIN (title gin_trgm_ops);

-- (Opsional) Tambahkan B-Tree index pada kolom chapter_number di tabel chapters
-- untuk mempercepat sorting bab.
CREATE INDEX IF NOT EXISTS idx_chapters_novel_number
ON chapters (novel_id, chapter_number);
