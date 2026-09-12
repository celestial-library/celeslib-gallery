---
description: Rencana Komprehensif Arsitektur & Efisiensi Celeslib Webnovel (Revisi Pasca Audit)
author: Antigravity (AI Advisor)
status: ACTIVE
---

# Celeslib Refactoring & Efficiency Plan (Revisi Arsitektural)

**Tujuan Dokumen:**
Dokumen ini telah direvisi secara radikal setelah audit kode. Rencana sebelumnya hanya berfokus pada "kosmetik" pemisahan HTML, namun gagal menyelesaikan akar masalah kebengkakan file. Rencana baru ini berfokus 100% pada pemisahan **Backend Mutation (API)** dari **Frontend View**, serta penegakan Type Safety secara menyeluruh.

---

## FASE 1: PEMBERSIHAN SISA HUTANG TIPE (`any`)
**Kondisi Saat Ini:** Terdapat deklarasi tipe `any` yang tertinggal di file kritis.
**Instruksi Eksekusi AI:**
1. **Target Utama:** Buka `src/pages/library/index.astro`. Ganti 12+ penggunaan `any` dengan interface yang sesuai dari `src/lib/types.ts` (`Novel`, `Chapter`, `ReadingHistoryItem`).
2. **Target Lainnya:** Periksa `src/pages/admin/index.astro`, `src/pages/author/new-novel.astro`, `src/pages/series/[slug].astro` (pada blok `.sort`), dan hapus sisa tipe `any`.

## FASE 2: EKSTRAKSI API UNTUK KOMPONEN MANDIRI (CRITICAL)
**Kondisi Saat Ini:** File `series/[slug].astro` dan `read/[id].astro` membengkak hingga 600-700 baris karena menampung ratusan baris kode `if (Astro.request.method === "POST")` untuk bookmark dan komentar. Komponen `<CommentSection />` saat ini masih menggunakan `fetch(window.location.href)` yang membuat modularitas menjadi palsu.
**Instruksi Eksekusi AI:**
1. **Buat REST API Mandiri:**
   - Buat file `src/pages/api/comments.ts`. Pindahkan logika POST (insert komentar) dari file halaman ke endpoint ini.
   - Buat file `src/pages/api/bookmarks.ts`. Pindahkan logika POST (add/remove bookmark) ke endpoint ini.
2. **Ubah Fetch di Komponen:**
   - Modifikasi `<script>` di `src/components/comments/CommentSection.astro` agar mengirim *payload* JSON ke `/api/comments` dan bukan `window.location.href`.
   - Modifikasi logika Vanilla JS untuk Bookmark agar menembak `/api/bookmarks`.
3. **Pangkas Halaman Induk (The Monolith Purge):**
   - Hapus blok panjang `if (Astro.request.method === "POST")` di bagian frontmatter `src/pages/series/[slug].astro` dan `src/pages/read/[id].astro`.
   - Ini akan secara otomatis menyusutkan baris kode hingga ratusan baris.

## FASE 3: PENANGANAN ERROR & USER FEEDBACK (UX)
**Kondisi Saat Ini:** Jika *fetch* API gagal, UI hanya menampilkan `console.error` dan user tidak tahu apa yang terjadi (Silent error).
**Instruksi Eksekusi AI:**
1. Hentikan praktik *silent fail*. Dalam fungsi fetch API (misal di `CommentSection.astro`), jika `!res.ok`, tampilkan pesan *error* secara visual ke pengguna. 
2. Karena belum ada komponen Toast, cukup ubah teks tombol (contoh: "Gagal Kirim!") secara sementara, atau tambahkan elemen `<div id="error-message">` yang di-toggle visibility-nya via JS jika terjadi error.

---
**ATURAN KERJA UNTUK AI EKSEKUTOR:**
- **JANGAN** menggunakan asumsi. Baca skema database Supabase atau interface di `src/lib/types.ts` dengan teliti sebelum menulis endpoint API.
- **JANGAN** membuat *breaking changes*. Lakukan ekstraksi endpoint satu per satu. Misalnya, buat `/api/comments` dulu, pastikan jalan, baru hapus kode aslinya di `series` dan `read`.
- Lakukan `npm run build` setelah setiap perubahan fase untuk memastikan tidak ada kesalahan TypeScript atau Astro SSR.
