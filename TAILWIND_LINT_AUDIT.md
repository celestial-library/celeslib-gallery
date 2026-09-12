# Audit dan Rencana Perbaikan Linting & TypeScript (Revisi)

Berdasarkan laporan *IDE problems* terbaru, terdapat sisa hutang teknis berupa *Type Errors (TypeScript)* dan *Tailwind CSS Warnings* yang harus dibersihkan secara tuntas. Dokumen ini adalah peta jalan (roadmap) untuk menyelesaikan semua error tersebut.

## 1. Type Errors & Null Safety (TypeScript)

### A. TypeScript di Halaman Astro & Komponen
1. **`src/pages/admin/index.astro`**:
   - Error saat mapping `AdminChapterActivity`. Properti `novels` (array atau objek tunggal) mengalami *mismatch* karena properti `title` dianggap *any* atau salah tipe array/objek.
   - Error `new Date(value)` overload mismatch. Variabel `created_at` (atau sejenisnya) terdeteksi sebagai `string | undefined`, padahal `Date` butuh `string | number | Date`.
2. **`src/pages/library/index.astro`**:
   - Data array mengandung `null` yang tidak bisa masuk ke `LibraryDisplayItem[]`. Perlu menambahkan filter `.filter(Boolean)`.
   - Properti `updated_at` mewajibkan tipe spesifik namun diterima secara *optional*, menyebabkan *Type predicate error*.
3. **`src/pages/search.astro`**:
   - Potensi *null* pada tipe data string (`Type 'string | null' is not assignable to type 'string'`).
   - Parameter fungsi DOM seperti `btnId`, `menuId`, `iconId` memiliki tipe implisit `any`. Harus diberi tipe `(btnId: string, ...)`.
   - Error pengikatan event DOM: `EventTarget | null` tidak bisa dimasukkan ke `Node | null`. Harus di-*cast* misal dengan `e.target as Node`.
4. **`src/pages/series/[slug].astro`**:
   - `Cannot find name 'Novel'` dan `Cannot find name 'ChapterItem'`. Import untuk interface `Novel` dan komponen `ChapterItem` terhapus atau terlupakan dan harus ditambahkan kembali di blok frontmatter.
5. **`src/components/home/HeroCarousel.astro`**:
   - Variabel `carousel` (elemen DOM) is possibly `null` pada saat mengakses/mengubah posisinya (`carousel.scrollLeft`, dsb.). Harus dibungkus dengan pengecekan *null* yang lebih komprehensif.

### B. Masalah Modul & Tipe Global
- **`src/lib/supabase.ts` & `src/pages/api/upload.ts`**:
  - Peringatan klasik `Cannot find module 'cloudflare:workers'`. Solusi yang paling tepat adalah memastikan instalasi `@cloudflare/workers-types` dan/atau menambahkannya di referensi tipe `tsconfig.json` atau `env.d.ts`.

---

## 2. Peringatan Tailwind CSS (v4 Deprecations & Arbitrary Values)

Mayoritas masalah ini berasal dari penggunaan format kelas usang atau format arbitrer yang tidak lagi standar:

### Penggantian Gradient (Linear)
Tailwind menyarankan perubahan penamaan fungsi gradien agar lebih eksplisit:
- `bg-gradient-to-t` ➡️ `bg-linear-to-t`
- `bg-gradient-to-b` ➡️ `bg-linear-to-b`
- `bg-gradient-to-l` ➡️ `bg-linear-to-l`
- `bg-gradient-to-tr` ➡️ `bg-linear-to-tr`
- `bg-gradient-to-br` ➡️ `bg-linear-to-br`

**File yang terdampak:**
- `src/pages/series/[slug].astro`
- `src/components/ui/HorizontalNovelCard.astro`
- `src/components/navbar/UserProfileMenu.astro`
- `src/pages/author/index.astro`
- `src/pages/author/novel/[id]/index.astro`

### Pembersihan Arbitrary Values
- `blur-[8px]` ➡️ `blur-sm` (di `src/pages/series/[slug].astro`)
- `aspect-[3/4]` ➡️ `aspect-3/4` (di `src/components/home/LatestUpdates.astro`, `admin/novels/create.astro`, `admin/novels/edit.astro`, `author/index.astro`, `author/novel/[id]/index.astro`)

### CSS Global
- **`src/styles/global.css`**: Terdapat peringatan `Unknown at rule @custom-variant`. Jika proyek memang menggunakan konfigurasi khusus (misalnya transisi warna tema), pastikan sintaks ini didukung oleh setup postcss/tailwind saat ini atau diabaikan secara aman.

---

## 3. Rencana Eksekusi Bertahap (Incremental Implementation)

Jika rencana ini disetujui, kita akan mengeksekusi perbaikan dengan urutan berikut:

1. **Fase 1 (Import & Tipe Global):** 
   - Memperbaiki import `Novel` dan `ChapterItem` di `series/[slug].astro`.
   - Mengatasi tipe modul `cloudflare:workers` yang *missing*.
2. **Fase 2 (TypeScript Runtime & DOM):** 
   - Mengamankan tipe data (casting, optional chaining, null-checking) di `admin/index.astro`, `library/index.astro`, `search.astro`, dan `HeroCarousel.astro`.
3. **Fase 3 (Tailwind Legacy Cleanup):** 
   - Melakukan sapu bersih massal menggunakan mekanisme *Find & Replace* untuk string `bg-gradient-to-*`, `aspect-[3/4]`, dan `blur-[8px]` di seluruh proyek.
4. **Fase 4 (Validasi):** 
   - Menjalankan kompilasi ulang (build) untuk memastikan semua *linter errors* menjadi angka 0 mutlak. 

*Menunggu konfirmasi dari pengguna untuk memulai Fase 1 dan Fase 2 terlebih dahulu...*
