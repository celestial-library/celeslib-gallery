# 🚀 Panduan Onboarding Celeslib (Untuk Prompter & AI Agent)

Selamat datang di *Celeslib Webnovel*! Panduan ini dirancang sangat mendasar agar manusia (prompter) paling pemula maupun AI Agent yang baru di-*spawn* bisa langsung mengerti cara kerja proyek ini.

---

## 🎯 1. Apa itu Celeslib? (Tech Stack Utama)
Celeslib adalah platform membaca Webnovel. Teknologi yang kita gunakan:
- **Framework Utama:** Astro (SSR Mode - Berjalan di Server). Menggunakan View Transitions.
- **Database:** Supabase (PostgreSQL).
- **Autentikasi:** Clerk (Sistem Login/Daftar).
- **Styling UI:** Tailwind CSS (Berpatokan pada standarisasi desain *Untitled UI* bergaya Enterprise, dengan Command Palette, Collapsible Sidebar, dan Dark/Light Mode).
- **Rich Text Editor:** Tiptap (Digunakan untuk penulisan bab).
- **Hosting/Asset:** Cloudflare Pages & Workers / R2 (Untuk gambar).

### Struktur Folder Penting:
1. `src/pages/` ➡️ Halaman publik (Beranda, Detail Novel, Baca Bab).
2. `src/pages/admin/` ➡️ **Pusat Komando Tunggal**. Tidak ada peran *Author* terpisah. Semua manajemen novel, bab, dan *user* dilakukan secara tersentralisasi oleh Administrator di sini.
3. `src/components/` ➡️ Pecahan UI. Terdapat folder khusus `admin/` untuk komponen dashboard (seperti `AdminSidebar.astro`), `editor/`, dan `ui/` (umum).
4. `src/pages/api/` ➡️ Tempat "Backend" bekerja. Semua transaksi form (upload cover, simpan bab) diproses di sini sebelum masuk ke Supabase.

---

## 🔄 2. Cara Cepat Mengejar Ketertinggalan (Context Refresh)
Jika kamu membuka sesi percakapan baru, lakukan ini untuk mendapatkan konteks instan:
1. Cek riwayat terakhir: Jalankan perintah `git log -n 5 --oneline` di terminal.
2. Cek Laporan Terakhir: Cek folder `laporan/` untuk membaca catatan keputusan arsitektur (ADR). Salah satu keputusan terbesar adalah penghapusan peran Author menjadi tersentralisasi di Admin.
3. Cek UI Referensi: Folder `reff-dashboard-admin/` berisi tangkapan layar desain Untitled UI yang menjadi panduan mutlak tata letak halaman admin.

---

## 🛑 3. Aturan Emas (Hukum Tertinggi Proyek Ini)
Setiap Agent atau Prompter **WAJIB** mematuhi aturan ini sebelum menyentuh kode:

### A. Aturan Database & Akses
- **Hanya Ada Admin & Publik:** Peran *Author* independen telah **DIHAPUS**. Admin memegang kontrol penuh atas kueri data manajemen.
- **`supabase` (Klien Anonim):** Gunakan di halaman publik yang bergantung pada RLS (menyembunyikan *draft*).
- **`supabaseAdmin` (Bypass RLS):** Wajib divalidasi dengan `locals.auth().userId` sebelum dipakai di halaman `/admin/*` atau `/api/*`.

### B. Aturan UI/UX (Astro View Transitions & Untitled UI)
- **Desain Enterprise:** Jauhi desain aplikasi mobile kasual (jangan gunakan *border-radius* raksasa seperti `rounded-xl`, gunakan `rounded-md` atau `rounded-sm`). Desain harus padat, informatif, dan tegas.
- **Astro View Transitions:** Karena Astro melakukan navigasi *client-side*, skrip Vanilla JS (seperti filter search lokal atau tema) **TIDAK BOLEH** hanya menggunakan `DOMContentLoaded`. **WAJIB** menggunakan *event listener* `astro:page-load` atau `astro:after-swap` agar tidak mati saat pindah halaman.
- **Animasi Tema:** Jangan menaruh `transition-colors duration-300` secara global di `<body>` karena akan memicu "Flash of White" (FOUC) setiap kali *view transitions* merender halaman. Perubahan tema harus instan.

### C. Search & Command Palette
Pencarian harus instan (*real-time*). Untuk UI global, kita menggunakan gaya "Command Palette" (Ctrl+K). Untuk halaman tabel seperti `/admin/novels`, pencarian langsung memfilter DOM tabel (Vanilla JS) secara *live*.

---

## 🤖 4. Contoh Instruksi Prompt Awal (Bagi Prompter ke AI Baru)
Jika kamu membuka sesi obrolan baru dengan AI, berikan pesan ini sebagai instruksi pertama:

> "Halo Agent, jadikan file `.agents/ONBOARDING.md` sebagai panduan absolutmu memahami arsitektur Celeslib. Berperanlah sebagai manajer teknis yang keras dan langsung pada intinya. Tugas kita sekarang adalah: [SEBUTKAN_FITUR_DISINI]."
