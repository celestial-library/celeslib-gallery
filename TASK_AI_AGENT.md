# 🤖 TASK LIST: AI AGENT (AUTOMATION & CODE REFACTOR)
> **PIC**: Antigravity AI Agent  
> **Workspace**: Codebase `celeslib-webnovel` & Supabase MCP / Cloudflare API  
> **Status**: Ready to Execute  

Dokumen ini mendokumentasikan roadmap teknis yang akan dieksekusi oleh AI Agent secara otonom, mulai dari perbaikan skema database, eliminasi bottleneck query, pembuatan API upload R2, hingga pengujian build.

---

## 🛡️ TIKET 1: Hardening Database Supabase (Keamanan & Indexing)
Target: Menutup celah keamanan RLS dan mempercepat pembacaan data di PostgreSQL.

- [x] **1.1. Aktifkan Row Level Security (RLS)** pada seluruh tabel:
  - `profiles` (RLS ENABLED)
  - `novels` (RLS ENABLED)
  - `chapters` (RLS ENABLED)
  - `reading_history` (RLS ENABLED)
  - `user_library` (RLS ENABLED)
  - `comments` (RLS ENABLED)
  - `reports` (RLS ENABLED)
- [x] **1.2. Pasang Kebijakan Akses (RLS Policies)**:
  - **`novels` & `chapters`**: Publik boleh `SELECT` novel/chapter yang dipublikasikan (`status IN ('published', 'ongoing', 'completed')`). Semua operasi write diamankan lewat `supabaseAdmin` service_role di server-side.
  - **`profiles`**: Publik boleh membaca data profil dasar (`SELECT USING (true)`). Write via `supabaseAdmin`.
  - **`comments`**: Publik boleh baca komentar (`SELECT USING (true)`). Insert/Delete diamankan via `supabaseAdmin`.
  - **`user_library` & `reading_history`**: RLS aktif. Operasi sinkronisasi dan tracking diamankan via `supabaseAdmin`.
  - **`supabaseAdmin` client**: Dikonfigurasi di `src/lib/supabase.ts` dengan `SUPABASE_SERVICE_ROLE_KEY`. Sebanyak 15 file write operations telah dimigrasi.
- [x] **1.3. Buat Index Relasi (B-Tree)**:
  - `CREATE INDEX idx_chapters_novel_id ON chapters(novel_id);` (Sudah ada)
  - `CREATE INDEX idx_chapters_number ON chapters(novel_id, chapter_number);` (Sudah ada)
  - `CREATE INDEX idx_comments_chapter_id ON comments(chapter_id, created_at DESC);` (Sudah ada)
  - `CREATE INDEX idx_reading_history_user ON reading_history(user_id, updated_at DESC);` (Sudah ada)
  - `CREATE INDEX idx_novels_status_updated ON novels(status, updated_at DESC);` (Sudah ada)
- [x] **1.4. Pasang GIN Trigram Index untuk Pencarian Judul**:
  - Aktifkan ekstensi `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (Sudah aktif)
  - `CREATE INDEX idx_novels_title_trgm ON novels USING gin (title gin_trgm_ops);` (Sudah ada)
- [x] **1.5. Denormalisasi Kolom Counter di Tabel `novels`**:
  - Kolom `chapter_count` dan `latest_chapter_number` sudah tersedia.
  - Trigger `sync_novel_chapter_stats` otomatis mengupdate counter saat chapter dibuat/diubah/dihapus.

---

## ⚡ TIKET 2: Refactor Query & Eliminasi Bottleneck di Astro
Target: Menghapus query rakus N+1 dan memangkas waktu Time to First Byte (TTFB).

- [x] **2.1. Refactor [index.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/index.astro)**:
  - Hapus penarikan seluruh data chapter `chapters ( chapter_number )`.
  - Gunakan kolom denormalisasi `chapter_count` dan `latest_chapter_number`.
  - Urutkan novel populer berdasarkan metrik nyata (`views`).
- [x] **2.2. Refactor [series/[slug].astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/series/%5Bslug%5D.astro)**:
  - Eksekusi `increment_views` dipindahkan ke endpoint latar belakang `/api/views` yang dipanggil client-side.
  - Query bookmark count, status bookmark, dan rekomendasi digabungkan dalam `Promise.all` paralel.
- [x] **2.3. Refactor [read/[id].astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/read/%5Bid%5D.astro)**:
  - Eliminasi penarikan seluruh chapter array dan pemindaian `findIndex()`.
  - Digantikan dengan 2 query PostgreSQL ber-limit 1 untuk bab sebelumnya (`lt`) dan selanjutnya (`gt`).
  - Pencatatan riwayat baca `reading_history` berjalan secara asynchronous client-side beacon.
- [x] **2.4. Refactor [search.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/search.astro)**:
  - Eliminasi scanning seluruh tag database per request.
  - Menggunakan daftar master genre terindeks dengan pencarian judul case-insensitive/trigram.

---

## 📦 TIKET 3: Integrasi Cloudflare R2 & Pipeline Upload Cover
Target: Mengganti input text URL dengan penyimpanan CDN mandiri berkecepatan tinggi tanpa biaya egress.

- [x] **3.1. Binding R2 di [wrangler.json](file:///home/whise/project/project-pribadi/celeslib-webnovel/wrangler.json)**:
  - Binding `ASSETS_BUCKET` untuk bucket `celeslib-assets` terpasang.
- [x] **3.2. Buat Endpoint API `/api/upload`**:
  - Validasi autentikasi Clerk (hanya user login yang diizinkan).
  - Validasi MIME type (JPEG, PNG, WebP, GIF) dan ukuran (maks 5MB).
  - Simpan ke R2 dengan UUID unik di path `covers/...`.
  - Kembalikan URL publik: `https://cdn.celeslib.cloud/[filename]`.
- [x] **3.3. Update Form UI**:
  - [author/new-novel.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/author/new-novel.astro): file upload component + live preview + fallback direct URL.
  - [admin/novels/create.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/admin/novels/create.astro): file upload R2 + live preview + feedback progress.
  - [admin/novels/edit.astro](file:///home/whise/project/project-pribadi/celeslib-webnovel/src/pages/admin/novels/edit.astro): cover upload R2 + preview + update cover_url.

---

## 🌐 TIKET 4: Edge Caching & Validasi Akhir
Target: Memastikan performa maksimal dan stabilitas build.

- [x] **4.1. Header Caching**:
  - Pasang header `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` untuk halaman cerita publik (`/`, `/series/*`, `/read/*`, `/search`) saat diakses pengunjung anonim.
  - Header `Cache-Control: private, no-cache, no-store, must-revalidate` dipasang secara ketat untuk rute private (`/admin/*`, `/author/*`, `/library/*`, `/api/*`) dan user terautentikasi melalui middleware.
- [x] **4.2. Build & Type Checking**:
  - `npm run build` berhasil 100% tanpa kesalahan kompilasi TypeScript atau routing Astro (`Server built in 15.08s`).
- [x] **4.3. Update Dokumentasi**:
  - Perbarui walkthrough dan checklist tugas proyek.
