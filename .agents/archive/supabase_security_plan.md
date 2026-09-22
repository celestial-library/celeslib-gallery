# Supabase Security & Anti-DDoS Plan

Dokumen ini berisi langkah-langkah pengamanan spesifik untuk lapisan database (Supabase) guna mencegah kebocoran API, *scraping* massal, dan serangan DDoS.

## Phase 1: Network Cloaking (Menyembunyikan URL & Key)
Menghapus akses Supabase dari *client-side browser* dengan mengubah variabel publik menjadi variabel *server-side*.

- `[ ]` **Update Environment Variables:**
  - Hapus awalan `PUBLIC_` pada `.env`, `.env.local`, dan `.dev.vars`.
  - Ubah menjadi `SUPABASE_URL` dan `SUPABASE_ANON_KEY`.
- `[ ]` **Update Type Definitions:**
  - Ubah `src/env.d.ts` agar sesuai dengan nama variabel baru.
- `[ ]` **Update Supabase Client (`src/lib/supabase.ts`):**
  - Ubah pemanggilan `getEnvVar('PUBLIC_SUPABASE_URL')` menjadi `getEnvVar('SUPABASE_URL')`.

## Phase 2: PostgreSQL Statement Timeout (Anti-DDoS)
Mencegah *query* yang terlalu berat / *stuck* akibat serangan pencarian berulang yang membebani CPU.

- `[ ]` **Eksekusi SQL (Via Dashboard/MCP):**
  - Jalankan kueri berikut untuk membatasi eksekusi maksimal API menjadi 3 detik:
    ```sql
    ALTER ROLE authenticator SET statement_timeout = '3000';
    ```

## Phase 3: Optimasi Index (Anti-Scrape & Performance)
Memastikan operasi *read* (yang paling sering diserang *scraper*) berjalan super cepat tanpa memicu *Full Table Scan*.

- `[ ]` **Eksekusi SQL (Via Dashboard/MCP):**
  - Buat *Index* pada kolom yang sering disaring:
    ```sql
    CREATE INDEX IF NOT EXISTS idx_novels_status ON public.novels(status);
    CREATE INDEX IF NOT EXISTS idx_novels_created_at ON public.novels(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chapters_novel_id ON public.chapters(novel_id);
    ```

## Phase 4: Surface Area Reduction (Manual Dashboard)
Menutup jalur REST API PostgREST untuk tabel-tabel internal yang tidak boleh diakses oleh publik.

- `[ ]` Buka Dasbor Supabase -> **API Settings**.
- `[ ]` Pada bagian **Table / View Routing**, nonaktifkan akses untuk tabel selain `novels` dan `chapters` (seperti profil internal atau konfigurasi admin).
