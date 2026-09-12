# 🚀 Panduan Onboarding Celeslib (Untuk Prompter & AI Agent)

Selamat datang di *Celeslib Webnovel*! Panduan ini dirancang sangat mendasar agar manusia (prompter) paling pemula maupun AI Agent yang baru di-*spawn* bisa langsung mengerti cara kerja proyek ini dalam 3 menit.

---

## 🎯 1. Apa itu Celeslib? (Untuk Pemula Mutlak)
Celeslib adalah platform membaca Webnovel. Teknologi yang kita gunakan (Tech Stack):
- **Framework Utama:** Astro (SSR Mode - Berjalan di Server, bukan cuma statis).
- **Database:** Supabase (PostgreSQL).
- **Autentikasi:** Clerk (Sistem Login/Daftar).
- **Styling:** Tailwind CSS (Mode Gelap/Terang).
- **Hosting/Deployment:** Cloudflare Pages & Workers.

### Struktur Folder Penting yang Wajib Kamu Tahu:
1. `src/pages/` ➡️ Berisi halaman utama. Contoh: `index.astro` (Beranda), `series/[slug].astro` (Halaman detail novel). Jangan menulis logika panjang di sini!
2. `src/components/` ➡️ Pecahan UI (Kartu novel, tombol, dll). Dibagi lagi jadi `ui/` (umum), `home/` (khusus beranda), `reader/` (khusus saat baca bab).
3. `src/pages/api/` ➡️ Tempat "Backend" bekerja. Semua transaksi database (tambah komentar, bookmark) diproses di sini.
4. `src/lib/types.ts` ➡️ "Kamus" tipe data. **DILARANG KERAS** menggunakan tipe `any` di proyek ini. Selalu pakai tipe dari file ini.

---

## 🔄 2. Cara Cepat Mengejar Ketertinggalan (Untuk Agent/Prompter Hiatus)
Jika kamu pernah mengerjakan ini lalu lama tidak menyentuhnya, jangan mulai dari nol! Lakukan ini untuk mendapatkan konteks instan:
1. Cek riwayat terakhir: Jalankan perintah `git log -n 5 --oneline` di terminal.
2. Cek Endpoint API terbaru: Jalankan `ls -la src/pages/api/` untuk melihat fitur backend apa yang sudah ada (misal: `comments.ts`, `bookmarks.ts`).
3. Cek Komponen UI terbaru: Jalankan `ls -la src/components/ui/`.
4. Rencana Terakhir: Baca `.agents/plans/celeslib_refactor_plan.md` untuk melihat fokus arsitektur terakhir yang dikerjakan.

---

## 🛑 3. Aturan Emas (Hukum Tertinggi Proyek Ini)
Setiap Agent atau Prompter **WAJIB** mematuhi 3 aturan ini sebelum menulis kode:

### A. Aturan Database (Supabase vs SupabaseAdmin)
- **`supabase` (Klien Anonim Publik):** Hanya gunakan klien ini di halaman publik (beranda, pencarian) yang menampilkan data berstatus *publish*. Klien ini dibatasi oleh aturan RLS (Row Level Security).
- **`supabaseAdmin` (Bypass Server-Side):** Gunakan ini HANYA di halaman terproteksi (Dashboard Admin/Author) atau di dalam `src/pages/api/`. Kamu WAJIB memvalidasi identitas user (`locals.auth().userId`) sebelum menjalankan *query*.

### B. Aturan File Halaman (Anti-Monolith)
Halaman seperti `series/[slug].astro` HANYA bertugas mengambil data (*fetch*) dan menyajikannya ke komponen. 
- **DILARANG** melempar ratusan baris kode HTML kotor ke dalam file halaman. Gunakan komponen di `src/components/ui/`.
- **DILARANG** melakukan mutasi POST (simpan data) langsung di file halaman. Kirim data menggunakan `fetch('/api/nama_endpoint')`.

### C. UX & Penanganan Error (Anti-Silent Fail)
- Jika *fetch* API gagal, jangan cuma menggunakan `console.error()`.
- Gunakan event Toast untuk memberi tahu pengguna:
  `window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: "Pesan error kamu", type: "error" } }));`

---

## 🤖 4. Contoh Instruksi Prompt Awal (Bagi Prompter ke AI Baru)
Jika kamu membuka sesi obrolan baru dengan AI, *copy-paste* pesan ini sebagai instruksi pertama:

> "Halo Agent, baca file `.agents/ONBOARDING.md` secara menyeluruh agar kamu memahami struktur dan aturan main Celeslib. Setelah itu, tolong bantu saya membuat fitur [SEBUTKAN_FITUR_KAMU_DISINI]."

---
*Dengan membaca dokumen ini, kamu sudah terkalibrasi dengan arsitektur Celeslib. Selamat bekerja!*
