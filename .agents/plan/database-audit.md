# Audit Database Celeslib — Laporan Lengkap

> Tanggal: 2026-09-20  
> Sumber data: Supabase MCP (project `khsbekxfvsloxrhwsjrv`, PostgreSQL 17, region `ap-southeast-1`)  
> Status: **DRAFT — belum dieksekusi, menunggu persetujuan**

---

## Ringkasan Eksekutif

| Aspek | Skor | Catatan |
|---|---|---|
| Normalisasi | ⚠️ Sedang | Kolom `tags` pada `novels` sebagai `text[]` melanggar 1NF; sudah ada `novel_genres` tapi `tags` terpisah |
| Indexing | ❌ Buruk | **11 foreign key tanpa index**, 1 index duplikat, 2 index tidak terpakai |
| Data Integrity | ⚠️ Sedang | **24 kolom nullable yang seharusnya NOT NULL**, FK actions tidak konsisten |
| RLS / Security | ⚠️ Sedang | Tabel `reports` punya RLS tapi **0 policy**, 2 fungsi tanpa `search_path`, extension di public schema |
| Caching | ⭐ Baik | Edge caching di Cloudflare sudah diterapkan di kode; belum ada database-level caching |
| Bloat | ⚠️ Sedang | Dead rows signifikan di `novels` (31), `reading_history` (53), `comments` (26) |
| Query Optimization | ⚠️ Perlu audit | Beberapa query `SELECT *` pada `chapters` (480 row × ~13KB content per baris) |

---

## 1. Skema & Normalisasi

### 1.1 Tabel Yang Ada (11 tabel)

| Tabel | Rows | Total Size | Fungsi |
|---|---|---|---|
| `chapters` | 480 | 4024 kB | Konten bab (tabel terbesar, avg ~13KB/row) |
| `novels` | 1 | 512 kB | Master novel |
| `translator_notes` | 0 | 176 kB | Catatan penerjemah |
| `reading_history` | 0 live, 53 dead | 96 kB | Riwayat baca user |
| `genres` | 36 | 64 kB | Master genre |
| `comments` | 0 live, 26 dead | 48 kB | Komentar |
| `user_library` | 0 live, 26 dead | 48 kB | Perpustakaan user |
| `profiles` | 11 | 48 kB | Profil user (Clerk sync) |
| `comment_likes` | 0 live, 13 dead | 48 kB | Like pada komentar |
| `novel_genres` | 1 | 24 kB | Junction table novel-genre |
| `reports` | 0 | 16 kB | Laporan user |

### 1.2 Temuan Normalisasi

#### 🔴 KRITIS: Kolom `tags` pada `novels` (Pelanggaran 1NF)
- `novels.tags` bertipe `text[]` (array PostgreSQL).
- Sudah ada tabel `genres` dan junction `novel_genres` untuk relasi many-to-many.
- **Dua sistem paralel** untuk hal yang sama → risiko inkonsistensi data.
- **Rekomendasi**: Migrasikan data `tags` ke `novel_genres`, lalu hapus kolom `tags`.

#### 🟡 PERHATIAN: Kolom `content` pada `chapters`
- Rata-rata 13.3 KB per chapter, max 32.5 KB.
- Saat query `SELECT *` dari `chapters`, seluruh konten ikut dimuat meskipun tidak dibutuhkan (contoh: halaman admin chapter list).
- **Rekomendasi**: Selalu gunakan `SELECT` eksplisit tanpa `content` di halaman listing. Pertimbangkan memindahkan `content` ke tabel terpisah `chapter_contents` jika skala bertambah (>10.000 chapters).

#### 🟡 PERHATIAN: Kolom `author_name_override` pada `novels`
- Untuk menampilkan nama author yang berbeda dari profil (misalnya pen name).
- Ini valid secara normalisasi karena merupakan override per-novel.
- **Tidak perlu aksi**, tapi pertimbangkan menambahkan `pen_name` ke `profiles` jika polanya konsisten per-author.

---

## 2. Indexing

### 2.1 Index Yang Sudah Ada (25 total)

```
chapters:        chapters_pkey, idx_chapters_novel_id, idx_chapters_novel_number
comment_likes:   comment_likes_pkey, comment_likes_comment_id_user_id_key (UNIQUE)
comments:        comments_pkey, idx_comments_chapter_id_created
genres:          genres_pkey, genres_name_key, genres_slug_key
novel_genres:    novel_genres_pkey (composite: novel_id, genre_id)
novels:          novels_pkey, novels_slug_key, idx_novels_status_updated, 
                 idx_novels_title_gin_trgm, idx_novels_title_trgm ← DUPLIKAT!
profiles:        profiles_pkey, profiles_username_key
reading_history: reading_history_pkey, reading_history_user_id_novel_id_key, 
                 idx_reading_history_user_updated
reports:         reports_pkey
translator_notes: translator_notes_pkey
user_library:    user_library_pkey, user_library_user_id_novel_id_key
```

### 2.2 🔴 Index Duplikat (Harus Dihapus)

| Index | Tabel | Masalah |
|---|---|---|
| `idx_novels_title_gin_trgm` | `novels` | **Identik** dengan `idx_novels_title_trgm`. Hapus salah satu. |

### 2.3 🔴 11 Foreign Key Tanpa Covering Index

Ini adalah temuan terberat dari sisi performa. Setiap kali PostgreSQL melakukan JOIN atau cascade delete, ia harus melakukan **sequential scan** pada tabel target.

| Tabel | FK Name | Kolom | Rekomendasi Index |
|---|---|---|---|
| `comment_likes` | `comment_likes_user_id_fkey` | `user_id` | `CREATE INDEX idx_comment_likes_user_id ON comment_likes(user_id);` |
| `comments` | `comments_novel_id_fkey` | `novel_id` | `CREATE INDEX idx_comments_novel_id ON comments(novel_id);` |
| `comments` | `comments_parent_id_fkey` | `parent_id` | `CREATE INDEX idx_comments_parent_id ON comments(parent_id);` |
| `comments` | `comments_user_id_fkey` | `user_id` | `CREATE INDEX idx_comments_user_id ON comments(user_id);` |
| `novel_genres` | `novel_genres_genre_id_fkey` | `genre_id` | `CREATE INDEX idx_novel_genres_genre_id ON novel_genres(genre_id);` |
| `novels` | `novels_author_id_fkey` | `author_id` | `CREATE INDEX idx_novels_author_id ON novels(author_id);` |
| `reading_history` | `reading_history_last_chapter_id_fkey` | `last_chapter_id` | `CREATE INDEX idx_reading_history_last_chapter ON reading_history(last_chapter_id);` |
| `reading_history` | `reading_history_novel_id_fkey` | `novel_id` | `CREATE INDEX idx_reading_history_novel_id ON reading_history(novel_id);` |
| `reports` | `reports_user_id_fkey` | `user_id` | `CREATE INDEX idx_reports_user_id ON reports(user_id);` |
| `translator_notes` | `translator_notes_chapter_id_fkey` | `chapter_id` | `CREATE INDEX idx_translator_notes_chapter_id ON translator_notes(chapter_id);` |
| `user_library` | `user_library_novel_id_fkey` | `novel_id` | `CREATE INDEX idx_user_library_novel_id ON user_library(novel_id);` |

### 2.4 🟡 Index Tidak Terpakai (Monitor)

| Index | Tabel | Catatan |
|---|---|---|
| `idx_comments_chapter_id_created` | `comments` | Belum ada data komentar, **jangan hapus** — akan terpakai saat komentar mulai aktif |
| `idx_novels_title_gin_trgm` | `novels` | Duplikat → hapus (lihat 2.2) |

---

## 3. Data Integrity

### 3.1 🔴 Kolom Yang Harus NOT NULL (Tapi Nullable)

Kolom-kolom berikut secara logika bisnis **tidak boleh kosong**, tapi database mengizinkan NULL:

| Tabel | Kolom | Alasan Harus NOT NULL |
|---|---|---|
| `chapters` | `novel_id` | Chapter tanpa novel = data yatim |
| `chapters` | `status` | Sudah ada default `'published'`, seharusnya NOT NULL |
| `chapters` | `created_at` | Sudah ada default `now()`, seharusnya NOT NULL |
| `comments` | `user_id` | Komentar anonim tidak didukung oleh aplikasi |
| `novels` | `author_id` | Novel tanpa author = data yatim |
| `novels` | `status` | Sudah ada default `'ongoing'`, seharusnya NOT NULL |
| `novels` | `created_at` | Sudah ada default, seharusnya NOT NULL |
| `novels` | `updated_at` | Sudah ada default, seharusnya NOT NULL |
| `novels` | `views` | Sudah ada default `0`, seharusnya NOT NULL |
| `novels` | `chapter_count` | Sudah ada default `0`, seharusnya NOT NULL |
| `novels` | `latest_chapter_number` | Sudah ada default `0`, seharusnya NOT NULL |
| `reading_history` | `user_id` | History tanpa user = data yatim |
| `reading_history` | `novel_id` | History tanpa novel = data yatim |
| `reading_history` | `updated_at` | Sudah ada default, seharusnya NOT NULL |
| `user_library` | `user_id` | Library tanpa user = data yatim |
| `user_library` | `novel_id` | Library tanpa novel = data yatim |
| `reports` | `user_id` | Laporan anonim tidak didukung |

### 3.2 🔴 Foreign Key ON DELETE Tidak Konsisten

| FK | Tabel | Ref | ON DELETE | Masalah |
|---|---|---|---|---|
| `novels_author_id_fkey` | `novels` | `profiles` | `NO ACTION` (a) | Jika profil dihapus, novel jadi yatim — **BERBAHAYA** |
| `reading_history_last_chapter_id_fkey` | `reading_history` | `chapters` | `NO ACTION` (a) | Jika chapter dihapus, history menunjuk ke chapter yang tidak ada |

Semua FK lainnya menggunakan `ON DELETE CASCADE` (c) yang sudah benar.

**Rekomendasi:**
```sql
-- Opsi: SET NULL (aman, data terjaga)
ALTER TABLE novels DROP CONSTRAINT novels_author_id_fkey;
ALTER TABLE novels ADD CONSTRAINT novels_author_id_fkey 
  FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE reading_history DROP CONSTRAINT reading_history_last_chapter_id_fkey;
ALTER TABLE reading_history ADD CONSTRAINT reading_history_last_chapter_id_fkey 
  FOREIGN KEY (last_chapter_id) REFERENCES chapters(id) ON DELETE SET NULL;
```

### 3.3 Trigger Yang Sudah Ada (Bagus!)
- `trg_sync_novel_chapter_stats` → AFTER INSERT/UPDATE/DELETE pada `chapters`: otomatis update `chapter_count` dan `latest_chapter_number` di `novels`. **Ini sudah benar dan penting.**

### 3.4 Stored Functions
- `increment_views(novel_id)` → increment counter views. ⚠️ **Tidak memiliki `search_path` yang fixed** (security warning).
- `sync_novel_chapter_stats()` → trigger function. ⚠️ **Tidak memiliki `search_path` yang fixed**.

---

## 4. RLS (Row Level Security)

### 4.1 Status RLS Per Tabel

Semua 11 tabel memiliki RLS **enabled** ✅

### 4.2 Policy Yang Ada (Hanya SELECT, Tidak Ada INSERT/UPDATE/DELETE)

| Tabel | Policy | Command | Kondisi |
|---|---|---|---|
| `chapters` | Public can read published chapters | SELECT | `status = 'published'` |
| `novels` | Public can read approved novels | SELECT | `status NOT IN ('pending', 'rejected')` |
| `comment_likes` | Public can read | SELECT | `true` |
| `comments` | Public can read | SELECT | `true` |
| `genres` | Allow public read-only | SELECT | `true` |
| `novel_genres` | Allow public read-only | SELECT | `true` |
| `profiles` | Public can read | SELECT | `true` |
| `reading_history` | Public can read | SELECT | `true` |
| `translator_notes` | Allow public read-only | SELECT | `true` |
| `user_library` | Public can read counts | SELECT | `true` |

### 4.3 🔴 Temuan Kritis

1. **`reports` tidak punya policy sama sekali** → tabel ini secara efektif **tidak bisa diakses** oleh siapapun kecuali service role. Perlu dikonfirmasi apakah ini disengaja.

2. **`reading_history` dan `user_library` terbuka untuk publik** → Semua orang bisa melihat riwayat baca dan perpustakaan semua user via anon key.
   - Karena Celeslib menggunakan Clerk (bukan Supabase Auth), `auth.uid()` selalu NULL → semua operasi via `supabaseAdmin` bypass RLS. Selama arsitektur client segregation diterapkan dengan benar, ini bukan risiko *langsung*.

3. **Tidak ada policy INSERT/UPDATE/DELETE untuk anon role** → Ini **benar** mengingat arsitektur yang menggunakan `supabaseAdmin` untuk semua operasi tulis.

### 4.4 🟡 Security: Extension di Public Schema
- `pg_trgm` terinstall di schema `public` → **seharusnya di `extensions` schema**.

### 4.5 🟡 Security: Function Tanpa Search Path
```sql
ALTER FUNCTION public.increment_views SET search_path = public;
ALTER FUNCTION public.sync_novel_chapter_stats SET search_path = public;
```

---

## 5. Bloat & VACUUM

### 5.1 Dead Rows (Data Sampah)

| Tabel | Live Rows | Dead Rows | Bloat % |
|---|---|---|---|
| `novels` | 1 | 31 | 3100% ⚠️ |
| `reading_history` | 0 | 53 | ∞ ⚠️ |
| `comments` | 0 | 26 | ∞ |
| `user_library` | 0 | 26 | ∞ |
| `profiles` | 11 | 31 | 281% |
| `novel_genres` | 1 | 20 | 2000% |
| `comment_likes` | 0 | 13 | ∞ |

**Rekomendasi:**
```sql
VACUUM ANALYZE novels;
VACUUM ANALYZE reading_history;
VACUUM ANALYZE comments;
VACUUM ANALYZE user_library;
VACUUM ANALYZE profiles;
VACUUM ANALYZE novel_genres;
VACUUM ANALYZE comment_likes;
```

> Supabase menjalankan autovacuum, tapi dengan data sedikit threshold mungkin belum tercapai. Manual vacuum aman dan instan.

---

## 6. ACID Compliance

PostgreSQL **secara bawaan sudah ACID-compliant**. Tidak ada konfigurasi tambahan yang diperlukan.

| Properti | Status | Catatan |
|---|---|---|
| **Atomicity** | ✅ | Semua transaksi bersifat atomik |
| **Consistency** | ⚠️ | Terganggu oleh nullable FK columns yang seharusnya NOT NULL (lihat §3.1) |
| **Isolation** | ✅ | Default `READ COMMITTED` sudah cukup untuk use case ini |
| **Durability** | ✅ | WAL (Write-Ahead Logging) aktif secara default |

**Peluang Peningkatan:**
- `increment_views` dipanggil via RPC. Jika banyak user mengakses novel yang sama secara bersamaan, bisa terjadi **contention** pada row lock. **Rekomendasi jangka panjang**: gunakan tabel `novel_views_buffer` terpisah dengan batch aggregation (CRON).

---

## 7. Query Optimization

### 7.1 🔴 SELECT * pada Chapters (Halaman Admin)

File: `src/pages/admin/novels/chapters/index.astro` line 60:
```sql
.select('*')  -- memuat 'content' (avg 13KB) untuk 480 baris = ~6.4MB
```

**Rekomendasi:**
```typescript
.select('id, novel_id, title, chapter_number, volume, status, is_premium, created_at')
```

### 7.2 🟡 API `/api/chapters` Mengembalikan Konten?
Perlu dicek apakah API ini juga mengembalikan kolom `content`. Jika ya, ini pemborosan bandwidth besar.

### 7.3 Trigram Index untuk Search
Sudah ada `idx_novels_title_trgm` (GIN trigram) — bagus untuk pencarian fuzzy. Pastikan query pencarian menggunakan operator `%` atau `ILIKE` agar index terpakai.

---

## 8. Caching Strategy

| Level | Status | Rekomendasi |
|---|---|---|
| **Edge (Cloudflare)** | ✅ Aktif | `s-maxage=300` pada halaman publik user anonim |
| **Database** | ⭕ Belum ada | Tidak diperlukan untuk skala saat ini |
| **Application** | ⭕ Belum ada | Pertimbangkan Cloudflare KV saat > 100 novels |

---

## 9. Connection Pooling

Supabase **sudah menyediakan PgBouncer** secara default (port `6543`, transaction mode). Cloudflare Workers menggunakan Supabase REST API (HTTP), sehingga pooling tradisional tidak relevan. **Tidak perlu konfigurasi tambahan.**

---

## 10. Sharding / Partitioning

**TIDAK DIPERLUKAN.** Dengan absolut yakin.

| Metrik | Nilai Saat Ini | Threshold Untuk Partitioning |
|---|---|---|
| Total data `chapters` | 4 MB | > 50 GB |
| Total rows `chapters` | 480 | > 10 juta |
| Concurrent users | < 100 | > 10.000 |

Partitioning menambah **kompleksitas operasional signifikan** tanpa benefit di skala ini. Pertimbangkan saat `chapters.content` melebihi **50 GB** (~3.7 juta chapter).

---

## 11. Rencana Refactoring (Prioritas)

### 🔴 Prioritas Tinggi (Lakukan Segera)

| # | Aksi | Dampak | Kompleksitas |
|---|---|---|---|
| 1 | Tambahkan 11 missing FK indexes | Performa | Rendah |
| 2 | Hapus index duplikat `idx_novels_title_gin_trgm` | Kebersihan | Rendah |
| 3 | Fix `SELECT *` di admin chapters → eksplisit tanpa `content` | Performa | Rendah |
| 4 | Fix `search_path` pada 2 functions | Security | Rendah |
| 5 | VACUUM ANALYZE pada tabel dengan dead rows tinggi | Storage | Rendah |

### 🟡 Prioritas Sedang (Sprint Berikutnya)

| # | Aksi | Dampak | Kompleksitas |
|---|---|---|---|
| 6 | Set NOT NULL pada kolom-kolom wajib (§3.1) | Integrity | Sedang |
| 7 | Fix FK ON DELETE untuk `novels_author_id` dan `reading_history_last_chapter_id` | Integrity | Sedang |
| 8 | Pindahkan `pg_trgm` dari `public` ke `extensions` schema | Security | Sedang |
| 9 | Tambahkan RLS policy pada tabel `reports` | Security | Rendah |
| 10 | Evaluasi apakah kolom `tags` masih diperlukan (vs `novel_genres`) | Normalisasi | Sedang |

### 🟢 Prioritas Rendah (Backlog / Saat Skala Naik)

| # | Aksi | Kapan |
|---|---|---|
| 11 | Pisahkan `chapters.content` ke tabel `chapter_contents` | Saat > 10K chapters |
| 12 | Implementasi view counter buffer table | Saat > 1K concurrent users |
| 13 | Tambahkan Cloudflare KV cache layer | Saat > 100 novels |
| 14 | Pertimbangkan Supabase Read Replicas | Saat > 10K concurrent users |

---

## 12. Migration Script (Prioritas Tinggi — Siap Eksekusi)

```sql
-- ================================================================
-- CELESLIB DATABASE OPTIMIZATION — PRIORITY HIGH
-- ================================================================

-- 1. Hapus index duplikat
DROP INDEX IF EXISTS idx_novels_title_gin_trgm;

-- 2. Tambahkan missing FK indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_comment_likes_user_id ON comment_likes(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_comments_novel_id ON comments(novel_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_comments_parent_id ON comments(parent_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_comments_user_id ON comments(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_novel_genres_genre_id ON novel_genres(genre_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_novels_author_id ON novels(author_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_reading_history_last_chapter ON reading_history(last_chapter_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_reading_history_novel_id ON reading_history(novel_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_reports_user_id ON reports(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_translator_notes_chapter_id ON translator_notes(chapter_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_library_novel_id ON user_library(novel_id);

-- 3. Fix function search_path
ALTER FUNCTION public.increment_views SET search_path = public;
ALTER FUNCTION public.sync_novel_chapter_stats SET search_path = public;

-- 4. VACUUM tabel dengan dead rows
VACUUM ANALYZE novels;
VACUUM ANALYZE reading_history;
VACUUM ANALYZE comments;
VACUUM ANALYZE user_library;
VACUUM ANALYZE profiles;
VACUUM ANALYZE novel_genres;
VACUUM ANALYZE comment_likes;
```

> **⚠️ Script di atas BELUM dijalankan. Menunggu konfirmasi.**
