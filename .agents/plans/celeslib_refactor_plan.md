---
description: Rencana Komprehensif Refactoring & Efisiensi Celeslib Webnovel
author: Antigravity (AI Advisor)
status: PROPOSED
---

# Celeslib Refactoring & Efficiency Plan

**Tujuan Dokumen:**
Dokumen ini disusun khusus agar dapat dipahami dan dieksekusi secara bertahap oleh *AI Agents* di masa mendatang. Tujuan utama dari rencana ini adalah untuk mengatasi masalah *monolithic files*, duplikasi kode, lemahnya *type-safety*, serta rapuhnya manajemen *state* Vanilla JS, **TANPA** merusak UI atau fungsi yang sudah berjalan.

---

## TAHAP 1: EKSTRAKSI KOMPONEN UI (UI REUSABILITY)
**Kondisi Saat Ini:** Struktur HTML untuk kartu novel dan daftar bab diduplikasi di banyak halaman (index, series, search, read).
**Instruksi Eksekusi AI:**
1. Buat file `src/components/ui/NovelCard.astro`.
   - **Props:** Menerima objek `novel` (id, title, slug, cover_url, dll) dan boolean opsional (seperti `showStats` atau `hideTitle`).
   - **Tugas:** Ekstrak elemen `<a class="relative rounded-sm overflow-hidden bg-zinc-900 group...">` dari `index.astro` dan `series/[slug].astro`.
2. Buat file `src/components/ui/ChapterItem.astro`.
   - **Props:** Menerima objek `chapter` (chapter_number, created_at, id) dan boolean `isRead`.
   - **Tugas:** Ekstrak elemen dari iterasi list chapter di `series/[slug].astro`.
3. Buat file `src/components/comments/CommentSection.astro`.
   - **Props:** Menerima `novelId` (untuk level series) atau `chapterId` (untuk level bacaan), `comments` array, dan `userId`.
   - **Tugas:** Pindahkan seluruh form komentar dan daftar render komentar, beserta `<script>` Vanilla JS miliknya.

## TAHAP 2: PENEGAKAN TYPE SAFETY (PENGHAPUSAN `any`)
**Kondisi Saat Ini:** Terdapat 51+ deklarasi tipe `any` (misal `chapters.map((c: any) => ...)`). Ini sangat berbahaya untuk jangka panjang.
**Instruksi Eksekusi AI:**
1. Buat file `src/lib/types.ts`.
2. Definisikan antarmuka (Interfaces) baku yang merepresentasikan tabel Supabase:
   - `export interface Profile { id: string, username: string, avatar_url: string }`
   - `export interface Novel { id: string, title: string, slug: string, cover_url: string, author_id: string, status: string, ... }`
   - `export interface Chapter { id: string, novel_id: string, chapter_number: number, title: string, content: string, created_at: string, ... }`
   - `export interface Comment { id: string, content: string, created_at: string, profiles: Profile, ... }`
3. Temukan setiap kemunculan `: any` di `.astro` file, lalu ganti dengan tipe data yang tepat. Pastikan impor dari `src/lib/types.ts`.

## TAHAP 3: REFAKTORISASI MANAJEMEN STATE INTERAKTIF
**Kondisi Saat Ini:** Manipulasi DOM sangat kotor menumpuk di file raksasa (Event listeners berserakan di tag `<script>` bawah halaman).
**Instruksi Eksekusi AI:**
1. **Pecah Skrip berdasarkan Komponen:** Jangan letakkan skrip global di Layout jika hanya dipakai di halaman spesifik.
2. Buat `src/components/ui/BookmarkButton.astro`.
   - Pindahkan form dan tombol *bookmark* (beserta morphIcon) ke dalamnya.
   - Pindahkan fungsi `initBookmark()` dari `<script>` di `series/[slug].astro` ke dalam *scoping script* komponen ini. Gunakan Astro `script` tag biasa (Astro otomatis membundel dan men-_scope_ eksekusinya).

## TAHAP 4: PENANGANAN ERROR & USER FEEDBACK (UX)
**Kondisi Saat Ini:** *Silent failures*. Jika form gagal disubmit, sistem hanya menembak `console.error()`.
**Instruksi Eksekusi AI:**
1. Buat sistem notifikasi UI ringan. Bisa berupa komponen `<Toast />` di `MainLayout.astro` yang merespons URL parameter (contoh: `?error=comment_failed`) atau membaca state dari sessionStorage.
2. Ubah blok `catch (err)` di *Action Handlers* agar tidak sekadar `console.error`, melainkan mengirimkan umpan balik ke klien, entah via redirect dengan *query params* atau menginisiasi komponen toast.

## TAHAP 5: PEMBERSIHAN MONOLITIK (ASSEMBLY)
**Kondisi Saat Ini:** `index.astro`, `series/[slug].astro`, `read/[id].astro` kelebihan muatan.
**Instruksi Eksekusi AI:**
1. Buka `src/pages/index.astro`. Ganti puluhan baris grid novel dengan iterasi sederhana: `{cards.map(novel => <NovelCard novel={novel} />)}`.
2. Lakukan hal yang sama untuk `series/[slug].astro` dan `read/[id].astro`.
3. Validasi akhir: Pastikan file yang tadinya 800-900 baris berhasil disusutkan menjadi 150-250 baris dengan keterbacaan tingkat tinggi. Pastikan jalankan `npm run build` setelah setiap perubahan untuk mengonfirmasi tidak ada UI/fungsi yang pecah.

---
**CATATAN KRITIS UNTUK AI:**
- Kerjakan **Tahap 1** dan **Tahap 2** terlebih dahulu sebelum membongkar file raksasa.
- Gunakan alat *replace_file_content* secara berhati-hati untuk menghindari kerusakan pada tag Astro yang tidak berpasangan.
- JANGAN menyentuh desain antarmuka (warna, rounded, padding). Fokus 100% pada ekstraksi arsitektur dan pengetikan (typing).
