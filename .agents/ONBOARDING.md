# 🚀 Panduan Onboarding Celeslib (Untuk Prompter & AI Agent)

Selamat datang di *Celeslib Webnovel*! Panduan ini dirancang sangat mendasar agar manusia (prompter) paling pemula maupun AI Agent yang baru di-*spawn* bisa langsung mengerti cara kerja proyek ini.

---

## 🎯 1. Apa itu Celeslib? (Tech Stack Utama)
Celeslib adalah platform membaca Webnovel. Teknologi yang kita gunakan:
- **Framework Utama:** Astro (SSR Mode - Berjalan di Server). Menggunakan View Transitions.
- **Database:** Supabase (PostgreSQL).
- **Autentikasi:** Clerk (Sistem Login/Daftar).
- **Styling UI:** Tailwind CSS (Berpatokan pada standarisasi desain *Untitled UI* bergaya Enterprise).
- **Rich Text Editor:** Tiptap (Digunakan untuk penulisan bab).
- **Hosting/Asset:** Cloudflare Pages & Workers / R2 (Untuk gambar).

### Struktur Folder Penting:
1. `src/pages/` ➡️ Halaman publik (Beranda, Detail Novel, Baca Bab).
2. `src/pages/admin/` ➡️ **Pusat Komando Tunggal**. Tidak ada peran *Author* terpisah. Semua manajemen tersentralisasi.
3. `src/components/` ➡️ Pecahan UI. Terdapat folder khusus `admin/`, `editor/`, `reader/`, dan `ui/`.
4. `src/pages/api/` ➡️ Tempat "Backend" bekerja. Semua transaksi diproses di sini.
5. `.agents/` ➡️ Berisi panduan rule AI, plan arsitektur, dan onboarding.

---

## 🔄 2. Cara Cepat Mengejar Ketertinggalan (Context Refresh)
1. **Baca Plan:** Cek direktori `.agents/plan/` untuk membaca blueprint arsitektur terbaru (misal: optimasi pencarian, caching, dan audit report).
2. **Cek Riwayat:** Jalankan `git log -n 5 --oneline` di terminal.
3. **Cek Referensi UI:** Buka folder `reff-dashboard-admin/` untuk melihat panduan UI.

---

## 🛑 3. Aturan Emas (Hukum Tertinggi Proyek Ini)

### A. Arsitektur Data & Akses (Supabase & Clerk)
- **Hanya Ada Admin & Publik:** Peran *Author* independen telah **DIHAPUS**. 
- **Verifikasi Role Database:** **DILARANG KERAS** melakukan *hardcode* email admin di source code (misal di `MainLayout.astro`). Selalu verifikasi role admin menggunakan kueri ke tabel `profiles.role` di Supabase.
- **Klien Publik (`supabase`):** Gunakan klien Anon Key hanya di halaman publik yang bergantung pada RLS (menyembunyikan *draft*).
- **Klien Admin (`supabaseAdmin`):** Wajib divalidasi dengan `locals.auth().userId` sebelum dipakai di halaman `/admin/*` atau `/api/*`.
- **Relasi Tags & Genres:** Kolom array `tags` pada tabel `novels` telah dihapus. Data tag dan genre disimpan di tabel terpisah dengan arsitektur relasional (*junction table*: `novel_tags` dan `novel_genres`). Gunakan view `vw_novels_search` untuk pencarian, dan RPC `set_novel_tags` untuk melakukan *upsert* saat operasi edit/create novel.

### B. Performa Tinggi & Skalabilitas (Sangat Penting)
- **In-Memory Client-Side Rendering:** Untuk data yang masif (seperti >1.000 bab di Daftar Isi atau Halaman Series), **HINDARI** mapping komponen langsung di server (SSR Overfetching). Gunakan arsitektur *Client-Side In-Memory*: Astro mengirim DOM kosong, lalu *Vanilla JS* mengambil data via `/api/*` dalam bentuk JSON dan memetakan ke `innerHTML`.
- **Deduplikasi API Analytics:** Endpoint seperti `/api/views` atau `/api/history` **WAJIB** dicek duplikasinya di klien (menggunakan `sessionStorage` atau `localStorage`) sebelum di-fetch untuk mencegah spam/bot.
- **Core Web Vitals:** Gambar utama (Hero/Sampul atas) **WAJIB** menggunakan atribut `fetchpriority="high"` dan `loading="eager"`. Gambar di luar layar wajib `loading="lazy"`.
- **Database Indexing:** Kolom yang sering dicari (seperti judul novel) wajib menggunakan ekstensi `pg_trgm` dan **GIN Index** di PostgreSQL.
- **Rate Limiting:** Selalu gunakan *Cloudflare Workers Rate Limit Binding* untuk API, jangan gunakan in-memory middleware karena tidak berfungsi di arsitektur *Edge*.

### C. Aturan UI/UX (Astro View Transitions)
- **Desain Enterprise:** Gunakan *border-radius* wajar (`rounded-sm` atau `rounded`), bukan raksasa. Animasi harus instan tanpa efek *bounce*.
- **Astro Lifecycle:** Skrip Vanilla JS **TIDAK BOLEH** hanya menggunakan `DOMContentLoaded`. **WAJIB** diregister juga ke *event listener* `astro:page-load` atau `astro:after-swap` agar tidak mati saat pindah halaman.
- **Modal UX:** Pada halaman utama (Desktop), gunakan *slide-left popover* dari tombol gear. Di halaman pembaca mobile, gunakan *Bottom Sheet* setinggi 50vh tanpa *backdrop* gelap agar navigasi tetap bersih.

---

## 🤖 4. Contoh Instruksi Prompt Awal (Bagi Prompter ke AI Baru)
Jika kamu membuka sesi obrolan baru dengan AI Eksekutor, berikan pesan ini:

> "Halo Agent, jadikan file `.agents/ONBOARDING.md` sebagai panduan absolutmu memahami arsitektur Celeslib. Berperanlah sebagai eksekutor yang teliti. Jangan melanggar aturan arsitektur performa di file ini. Tugas kita sekarang adalah: [SEBUTKAN_FITUR_DISINI]."
