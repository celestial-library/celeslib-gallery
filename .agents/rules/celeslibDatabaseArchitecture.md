---
trigger: always_on
---

# Celeslib Database, Auth, & RLS Architecture Guardrails

## 1. Arsitektur Pemisahan Auth (Clerk) vs Database (Supabase PostgreSQL)
Aplikasi Celeslib menggunakan **Clerk** sebagai identity provider dan **Supabase PostgreSQL** sebagai datastore.
Supabase **TIDAK** memverifikasi token Clerk secara otomatis di level PostgreSQL. Akibatnya:
- PostgreSQL mengevaluasi semua request via `supabase` (Anon Key) sebagai database role `anon` (`auth.uid()` adalah NULL).
- Row Level Security (RLS) pada tabel `novels` dan `chapters` menyembunyikan konten berstatus `pending` dan `rejected` dari role `anon`.

## 2. Manajemen Role & Otorisasi Murni Clerk (WAJIB DIIKUTI)
Sistem ini menggunakan **Custom JWT Claims dari Clerk** untuk otorisasi, **BUKAN** kueri database.
- **Mengecek Role Admin**:
  **DILARANG** melakukan kueri ke tabel `profiles` via `supabaseAdmin` hanya untuk mengecek role.
  **WAJIB** membaca langsung dari claims Clerk:
  ```typescript
  const auth = Astro.locals.auth();
  const userRole = (auth.sessionClaims?.metadata as any)?.role;
  if (userRole !== 'admin') { /* Tolak Akses */ }
  ```
- **Mengubah Role / Menghapus User**:
  Selalu gunakan `clerkClient` dari `@clerk/astro/server` untuk mutasi (update metadata / delete user). Setelah mutasi di Clerk berhasil, baru lakukan operasi yang sama di Supabase untuk sinkronisasi. Jangan pernah hanya mengubah di Supabase!
- **Sinkronisasi Profil**:
  Sinkronisasi data user dari Clerk ke tabel `profiles` Supabase hanya dilakukan asinkronus melalui **Webhook** (`/api/webhooks/clerk.ts`). Jangan letakkan kode sinkronisasi `profiles` di layout utama atau middleware karena akan merusak performa *edge rendering*.

## 3. Aturan Emas Client Segregation (Strict Client Separation)

### A. Client Publik (`supabase` dari `src/lib/supabase.ts`)
- **Fungsi**: Hanya untuk halaman publik yang membaca data berstatus rilis/publik.
- **Rute yang Diizinkan**: `src/pages/index.astro`, `src/pages/series/[slug].astro`, `src/pages/read/[id].astro`, `src/pages/search.astro`.
- **Karakteristik**:
  - Cepat dan aman di-cache di Edge CDN Cloudflare.
  - Bergantung penuh pada RLS SELECT policy untuk menyaring draf/pending content.
  - **DILARANG KERAS** menggunakan `supabase` (Anon) untuk operasi INSERT, UPDATE, DELETE, atau fetch data author draft.

### B. Client Admin (`supabaseAdmin` dari `src/lib/supabase.ts`)
- **Fungsi**: Untuk seluruh rute server-side yang terproteksi dan membutuhkan bypass RLS setelah verifikasi user (berdasarkan Clerk JWT Claims).
- **Rute yang Wajib Menggunakan `supabaseAdmin`**:
  - `src/pages/admin/*`
  - `src/pages/api/*`
- **Syarat Mutlak**:
  - Akses `auth.userId` **WAJIB** divalidasi sebelum query `supabaseAdmin` dijalankan.
  - Jangan pernah mengekspos `supabaseAdmin` atau `SUPABASE_SERVICE_ROLE_KEY` ke sisi browser/client-side script (`<script>`).

## 4. Keamanan Middleware & Rate Limiter
- Setiap fungsi proteksi API (misalnya Rate Limiter) harus bersifat **Fail-Closed**. Jika limiter gagal/error (blok `catch`), kembalikan error `500` atau `429`. Jangan pernah biarkan request lolos (*fail-open*) jika terjadi error keamanan.

## 5. Aturan R2 Assets Upload
- Cloudflare R2 binding `env.ASSETS_BUCKET` hanya aktif di Cloudflare Worker runtime (production/preview).
- Di local development (`npm run dev`), upload otomatis menyimpan file ke `public/uploads/covers/` lokal dan menghasilkan URL lokal `/uploads/covers/...`.
- **DILARANG KERAS** mengembalikan mock URL `https://cdn.celeslib.cloud/...` jika file fisiknya tidak benar-benar diunggah ke R2.

## 6. Troubleshooting Checklist
- Jika dashboard admin lambat saat meload daftar tabel: **Cek apakah ada kueri ke `profiles` untuk mengambil role secara sinkronus yang menghambat proses rendering.**
- Jika fitur "Ubah Role" tidak bekerja setelah submit: **Cek apakah endpoint sudah memanggil `clerkClient.users.updateUserMetadata` atau hanya mengupdate Supabase saja.**
