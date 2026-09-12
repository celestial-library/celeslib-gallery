# Audit dan Rencana Perbaikan Linting / Tailwind

Berdasarkan laporan *IDE problems* yang diberikan, terdapat puluhan peringatan (warnings) dan satu *type error* yang tersebar di berbagai komponen dan halaman. Peringatan ini mayoritas berasal dari **Tailwind CSS linter** yang merekomendasikan penggunaan *utility classes* standar daripada nilai arbitrer (arbitrary values) serta mendeteksi adanya kelas yang saling tumpang tindih (konflik properti CSS).

Dokumen ini berisi pemetaan masalah dan rencana eksekusi untuk menyelesaikannya.

## 1. Type Error (TypeScript)
**File:** `src/pages/read/[id].astro`
- **Masalah:** `Type 'string | undefined' is not assignable to type 'string'.` pada pemanggilan properti `currentChapterId={id}` di komponen `<TocModal>`.
- **Penyebab:** `const { id } = Astro.params;` menghasilkan tipe `string | undefined`, sementara `TocModal` mengharuskan `string`.
- **Rencana Solusi:** Tambahkan penanganan fallback atau type assertion, misalnya `currentChapterId={id || ""}` atau definisikan `id` sebagai `string` di atas karena kita tahu rute ini akan selalu memiliki ID.

## 2. Tailwind CSS: Arbitrary Values ke Standar (Spacing & Sizing)
Tailwind menyarankan penggunaan skala bawaan (dibagi 4) daripada menuliskan piksel secara manual dalam kurung siku `[...]`.

**Rencana Penggantian:**
- `max-w-[140px]` ➡️ `max-w-35`
- `max-h-[600px]` ➡️ `max-h-150`
- `min-h-[600px]` ➡️ `min-h-150`
- `top-[57px]` ➡️ `top-14.25`
- `w-[1px]` ➡️ `w-px`
- `h-[1px]` ➡️ `h-px`
- `h-[240px]` ➡️ `h-60`
- `md:h-[340px]` ➡️ `md:h-85`
- `z-[60]`, `z-[100]`, `z-[101]` ➡️ `z-60`, `z-100`, `z-101`
- `aspect-[3/4]` ➡️ `aspect-3/4`
- `aspect-[16/9]` ➡️ `aspect-video`
- `aspect-[21/9]` ➡️ `aspect-21/9`
- `aspect-[3/4.5]` ➡️ `aspect-3/4.5`
- `min-w-[170px]` ➡️ `min-w-42.5`
- `min-w-[180px]` ➡️ `min-w-45`
- `h-[50px]`, `w-[50px]` ➡️ `h-12.5`, `w-12.5`
- `right-[62px]` ➡️ `right-15.5`
- `max-h-[120px]` ➡️ `max-h-30`
- `min-w-[140px]` ➡️ `min-w-35`
- `w-[105px]` ➡️ `w-26.25`
- `md:w-[130px]` ➡️ `md:w-32.5`
- `min-w-[36px]`, `min-h-[36px]` ➡️ `min-w-9`, `min-h-9`
- `max-w-[280px]` ➡️ `max-w-70`
- `h-[45px]` ➡️ `h-11.25`

**Modifikasi Translasi & Gradien:**
- `translate-y-[-10px]` ➡️ `-translate-y-2.5`
- `bg-gradient-to-r` ➡️ `bg-linear-to-r`
- `bg-gradient-to-t` ➡️ `bg-linear-to-t`
- Kecerahan arbitrer: `bg-white/[0.01]` ➡️ `bg-white/1`, `bg-white/[0.02]` ➡️ `bg-white/2`, `bg-white/[0.03]` ➡️ `bg-white/3`

**Alias Lama ke Baru:**
- `flex-shrink-0` ➡️ `shrink-0`
- `flex-grow` ➡️ `grow`

## 3. Tailwind CSS: Konflik Kelas
Banyak elemen (terutama di `WritingStudio`, `MainLayout`, dan form pembuatan/edit novel) yang tidak sengaja memiliki kelas yang berlawanan dan saling meng-override.

**Daftar Temuan:**
- **`hidden` vs `flex`**: Muncul di `WritingStudio.astro`, `TocModal.astro`, `ChapterItem.astro`, `MainLayout.astro`, `create.astro`, `edit.astro`. Biasanya terjadi karena *copy-paste* atau penggunaan *responsive utility* yang salah urut, misal `<div class="hidden flex md:hidden">` atau ada kondisional *template literal* yang bertabrakan.
  - **Rencana Solusi:** Cari elemen yang memuat kedua kelas ini. Tentukan perilaku *default*-nya, hapus yang bertentangan. Jika ingin flex saat di mode desktop tapi *hidden* di mobile, pastikan syntax-nya adalah `hidden md:flex` atau sebaliknya, dan JANGAN mencampur `hidden flex` sekaligus di dalam atribut *string* utuh.
- **`relative` vs `sticky`**: Muncul di `MainLayout.astro` (line 86). Keduanya merupakan properti penempatan (positioning).
  - **Rencana Solusi:** Hapus `relative` dan tinggalkan `sticky` beserta arah penempatannya (misal `top-0`), karena `sticky` secara logis merupakan turunan perilaku `relative` jika batas layar belum dicapai.

## Langkah Eksekusi (Jika Disetujui):
1. **Langkah 1:** Perbaiki Type Error di `read/[id].astro` sebagai perbaikan fungsional.
2. **Langkah 2:** Eksekusi perbaikan *Find & Replace* di tingkat komponen (folder `src/components/`).
3. **Langkah 3:** Eksekusi perbaikan di tingkat layout (`src/layouts/MainLayout.astro`).
4. **Langkah 4:** Eksekusi perbaikan di tingkat halaman (*pages*, meliputi `admin`, `author`, `index.astro`, `search.astro`).
5. **Langkah 5:** Menjalankan linter secara lokal `npm run lint` dan `npm run build` untuk memastikan proyek bersih (zero warnings).

> **Aksi:** Tolong berikan konfirmasi apakah saya boleh melanjutkan eksekusi ke kode sumber mengikuti alur di atas.
