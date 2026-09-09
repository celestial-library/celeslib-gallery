# 🤖 TASK LIST: AI AGENT (AUTOMATION & CODE REFACTOR)
> **PIC**: Antigravity AI Agent  
> **Workspace**: Codebase `celeslib-webnovel` & Supabase MCP / Cloudflare API  
> **Status**: Ready to Execute  

Dokumen ini mendokumentasikan roadmap teknis yang akan dieksekusi oleh AI Agent secara otonom, mulai dari perbaikan skema database, eliminasi bottleneck query, pembuatan API upload R2, hingga pengujian build.

---

## 🛡️ TIKET 1: Hardening Database Supabase (Keamanan & Indexing)
Target: Menutup celah keamanan RLS dan mempercepat pembacaan data di PostgreSQL.

- [ ] **1.1. Aktifkan Row Level Security (RLS)** pada seluruh tabel:
  - `profiles`
  - `novels`
  - `chapters`
  - `reading_history`
  - `user_library`
  - `comments`
  - `reports`
- [ ] **1.2. Pasang Kebijakan Akses (RLS Policies)**:
  - **`novels` & `chapters`**: Publik boleh `SELECT` novel/chapter dengan `status = 'published'` (atau 'ongoing'/'completed'). Author hanya boleh `INSERT`/`UPDATE` karyanya sendiri. Admin memiliki akses penuh.
  - **`profiles`**: Publik boleh membaca data profil dasar (username, avatar). User hanya boleh update profil miliknya sendiri.
  - **`comments`**: Publik boleh baca komentar. User login boleh insert komentar dengan `user_id = auth.uid()`. Pemilik komentar atau admin boleh delete.
  - **`user_library` & `reading_history`**: Hanya pemilik (`user_id = auth.uid()`) yang boleh read/write datanya sendiri.
- [ ] **1.3. Buat Index Relasi (B-Tree)**:
  - `CREATE INDEX idx_chapters_novel_id ON chapters(novel_id);`
  - `CREATE INDEX idx_chapters_number ON chapters(novel_id, chapter_number);`
  - `CREATE INDEX idx_comments_chapter_id ON comments(chapter_id, created_at DESC);`
  - `CREATE INDEX idx_reading_history_user ON reading_history(user_id, updated_at DESC);`
  - `CREATE INDEX idx_novels_status_updated ON novels(status, updated_at DESC);`
- [ ] **1.4. Pasang GIN Trigram Index untuk Pencarian Judul**:
  - Aktifkan ekstensi `CREATE EXTENSION IF NOT EXISTS pg_trgm;`
  - `CREATE INDEX idx_novels_title_trgm ON novels USING gin (title gin_trgm_ops);`
- [ ] **1.5. Denormalisasi Kolom Counter di Tabel `novels`**:
  - Tambahkan kolom:
    ```sql
    ALTER TABLE novels ADD COLUMN IF NOT EXISTS chapter_count integer DEFAULT 0;
    ALTER TABLE novels ADD COLUMN IF NOT EXISTS latest_chapter_number double precision DEFAULT 0;
    ```
  - Buat Postgres Function & Trigger untuk mengupdate counter ini secara otomatis saat ada chapter yang ditambahkan, diubah statusnya, atau dihapus.

---

## ⚡ TIKET 2: Refactor Query & Eliminasi Bottleneck di Astro
Target: Menghapus query rakus N+1 dan memangkas waktu Time to First Byte (TTFB).

- [ ] **2.1. Refactor [index.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/index.astro)**:
  - Hapus penarikan seluruh data chapter `chapters ( chapter_number )`.
  - Gunakan kolom denormalisasi `chapter_count` dan `latest_chapter_number`.
  - Perbaiki sorting novel populer agar menggunakan metrik nyata (misal: `views` atau bookmark) alih-alih panjang array JavaScript di memori.
- [ ] **2.2. Refactor [series/[slug].astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/series/%5Bslug%5D.astro)**:
  - Pindahkan eksekusi `supabase.rpc('increment_views')` keluar dari SSR.
  - Buat endpoint ringan `/api/views` yang dipanggil di latar belakang oleh browser pengunjung.
  - Gabungkan query bookmark count dan detail novel agar tidak terjadi sequential roundtrip berkali-kali.
- [ ] **2.3. Refactor [read/[id].astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/read/%5Bid%5D.astro)**:
  - Hapus query penarikan seluruh chapter `select("id, chapter_number, title").eq("novel_id", ...)` yang memakai `Array.findIndex()`.
  - Ganti dengan 2 query spesifik ber-limit 1 di Postgres:
    ```sql
    -- Bab Sebelumnya
    SELECT id, chapter_number, title FROM chapters WHERE novel_id = $1 AND chapter_number < $2 AND status = 'published' ORDER BY chapter_number DESC LIMIT 1;
    -- Bab Selanjutnya
    SELECT id, chapter_number, title FROM chapters WHERE novel_id = $1 AND chapter_number > $2 AND status = 'published' ORDER BY chapter_number ASC LIMIT 1;
    ```
  - Pindahkan pencatatan `reading_history` ke background beacon client-side.
- [ ] **2.4. Refactor [search.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/search.astro)**:
  - Hapus penarikan seluruh tags dari tabel novel di setiap request pencarian.
  - Gunakan daftar genre master yang terdefinisi atau di-cache di memori/KV.
  - Manfaatkan GIN index Postgres untuk pencarian teks judul.

---

## 📦 TIKET 3: Integrasi Cloudflare R2 & Pipeline Upload Cover
Target: Mengganti input text URL dengan penyimpanan CDN mandiri berkecepatan tinggi tanpa biaya egress.

- [ ] **3.1. Binding R2 di [wrangler.json](file:///home/whise/project/project-pribadi/celeslib-webnovel/wrangler.json)**:
  - Tambahkan konfigurasi binding R2:
    ```json
    "r2_buckets": [
      {
        "binding": "ASSETS_BUCKET",
        "bucket_name": "celeslib-assets"
      }
    ]
    ```
- [ ] **3.2. Buat Endpoint API `/api/upload`**:
  - Validasi autentikasi Clerk (hanya user login / role author & admin yang bisa upload).
  - Validasi tipe MIME (hanya izinkan image: PNG, JPG, WebP) dan batasan ukuran (maksimal 2MB).
  - Simpan file ke R2 dengan penamaan unik (UUID / slug novel).
  - Kembalikan URL publik: `https://cdn.celeslib.cloud/covers/[filename]`.
- [ ] **3.3. Update Form UI**:
  - Modifikasi [author/new-novel.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/author/new-novel.astro) dan form admin untuk menyertakan komponen file upload dengan preview gambar real-time.

---

## 🌐 TIKET 4: Edge Caching & Validasi Akhir
Target: Memastikan performa maksimal dan stabilitas build.

- [ ] **4.1. Header Caching**:
  - Pasang header `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` untuk halaman cerita publik.
- [ ] **4.2. Build & Type Checking**:
  - Jalankan `npm run build` untuk memverifikasi tidak ada kesalahan kompilasi TypeScript atau routing Astro.
- [ ] **4.3. Update Dokumentasi**:
  - Perbarui walkthrough dan dokumentasi arsitektur proyek.
