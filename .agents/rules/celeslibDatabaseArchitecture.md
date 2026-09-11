---
trigger: always_on
---

# Celeslib Database & RLS Architecture Guardrails

## 1. Arsitektur Pemisahan Auth (Clerk) vs Database (Supabase PostgreSQL)
Aplikasi Celeslib menggunakan **Clerk** sebagai identity provider dan **Supabase PostgreSQL** sebagai datastore.
Supabase **TIDAK** memverifikasi token Clerk secara otomatis di level PostgreSQL. Akibatnya:
- PostgreSQL mengevaluasi semua request via `supabase` (Anon Key) sebagai database role `anon` (`auth.uid()` adalah NULL).
- Row Level Security (RLS) pada tabel `novels` dan `chapters` menyembunyikan konten berstatus `pending` dan `rejected` dari role `anon`.

## 2. Aturan Emas Client Segregation (Strict Client Separation)

### A. Client Publik (`supabase` dari `src/lib/supabase.ts`)
- **Fungsi**: Hanya untuk halaman publik yang membaca data berstatus rilis/publik.
- **Rute yang Diizinkan**:
  - `src/pages/index.astro` (Homepage)
  - `src/pages/series/[slug].astro` (Detail Novel)
  - `src/pages/read/[id].astro` (Baca Bab)
  - `src/pages/search.astro` (Pencarian Novel)
- **Karakteristik**:
  - Cepat dan aman di-cache di Edge CDN Cloudflare.
  - Bergantung penuh pada RLS SELECT policy untuk menyaring draf/pending content.
  - **DILARANG KERAS** menggunakan `supabase` (Anon) untuk operasi INSERT, UPDATE, DELETE, atau fetch data author draft.

### B. Client Admin (`supabaseAdmin` dari `src/lib/supabase.ts`)
- **Fungsi**: Untuk seluruh rute server-side yang terproteksi dan membutuhkan bypass RLS setelah verifikasi user.
- **Rute yang Wajib Menggunakan `supabaseAdmin`**:
  - `src/pages/author/*` (Dashboard Author, Tambah Novel, Tambah Bab)
  - `src/pages/admin/*` (Moderasi Admin, Approval, Manajemen User)
  - `src/pages/api/*` (API Endpoints: `/api/novels`, `/api/upload`, `/api/views`, `/api/history`, dll.)
  - `src/layouts/MainLayout.astro` (Sinkronisasi profil & role user Clerk ke tabel `profiles`)
- **Syarat Mutlak**:
  - Akses `auth.userId` dari `Astro.locals.auth()` atau `locals.auth()` **WAJIB** divalidasi sebelum query `supabaseAdmin` dijalankan.
  - Jangan pernah mengekspos `supabaseAdmin` atau `SUPABASE_SERVICE_ROLE_KEY` ke sisi browser/client-side script (`<script>`).

## 3. Aturan R2 Assets Upload
- Cloudflare R2 binding `env.ASSETS_BUCKET` hanya aktif di Cloudflare Worker runtime (production/preview).
- Di local development (`npm run dev`), upload otomatis menyimpan file ke `public/uploads/covers/` lokal dan menghasilkan URL lokal `/uploads/covers/...`.
- **DILARANG KERAS** mengembalikan mock URL `https://cdn.celeslib.cloud/...` jika file fisiknya tidak benar-benar diunggah ke R2.

## 4. Troubleshooting Checklist
- Jika dashboard author menampilkan *"Anda belum memiliki karya"* padahal novel baru saja dibuat: **Cek apakah query di halaman author memakai `supabase` (anon) bukannya `supabaseAdmin`!**
- Jika Worker mengembalikan HTTP 500 saat di-deploy ke Cloudflare: **Cek apakah ada pemanggilan `createClient` atau akses secrets di top-level module scope!**
