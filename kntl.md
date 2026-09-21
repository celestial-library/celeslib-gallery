# Agent Rules: Chapter Import & Synchronization Specification (Celeslib)

Dokumen ini adalah panduan aturan operasional agen (Agent Rulebook) untuk memproses, memformat, dan mengimpor bab terjemahan novel dari direktori terjemahan lokal (`/home/marenyole/Books/Translation/[Book Name]/`) ke dalam basis data Celeslib (`chapters` & `novels` Supabase).

---

## 1. Arsitektur & Ekspektasi Sistem Pembaca (Celeslib Reader)

Sebelum mengimpor bab, pahami bagaimana sistem membaca dan menampilkan konten:

### A. Tampilan Pembaca Web (`src/pages/read/[id].astro`)
- **Header Bab**: Halaman pembaca secara otomatis menampilkan:
  - Sub-judul: `Chapter {chapter.chapter_number}`
  - Judul Utama: `{chapter.title}`
- **Render Konten**:
  - Jika `chapter.content` berisi tag `<p>`, halaman merender langsung melalui `<div set:html={chapter.content} class="max-w-none space-y-6 [&_p]:mb-6 md:[&_p]:mb-8" />`.
  - Jika tidak ada tag HTML, pembaca melakukan fallback `split('\n')` mentah yang rentan menghasilkan spasi kosong dan merusak tag pemformatan.
- **Konsekuensi Kritis**:
  - **DILARANG** menyertakan baris `# Bab [Nomor]: [Judul]` atau `# Chapter [Nomor]: [Judul]` di dalam kolom `content`. Jika tidak dihapus, judul bab akan muncul ganda (di header pembaca dan di awal paragraf artikel).
  - Konten **WAJIB** dikonversi ke dalam format paragraf HTML (`<p>...</p>`) dengan pemformatan inline (`<em>`, `<strong>`, `<br>`).

---

## 2. Format Berkas Sumber Bab Terjemahan

Direktori sumber berkas bab terjemahan berada di:
`/home/marenyole/Books/Translation/[Book Name]/chapters/`

### A. Struktur Nama Berkas
- Pola penamaan: `chapter-01.md`, `chapter-02.md`, ..., `chapter-100.md`.
- Berkas indeks metadata story-skills: `_index.md` (**JANGAN** diimpor sebagai bab).

### B. Anatomi Berkas Markdown Bab
Setiap berkas Markdown memiliki struktur standar:

```markdown
---
title: Judul Bab Terjemahan
number: 1
status: draft
locations:
  - tingen-city
characters:
  - klein-moretti
arcs-advanced:
  - clown
word-count: 1586
---

# Bab 1: Judul Bab Terjemahan

Paragraf pertama isi novel...

Paragraf kedua isi novel...
```

### C. Aturan Parsing Sumber ke Target
1. **Frontmatter**:
   - `title`: Digunakan sebagai `chapter.title`.
   - `number`: Digunakan sebagai `chapter.chapter_number` (tipe float/numeric). Fallback jika tidak ada: ekstrak angka dari nama file (`chapter-(\d+).md`).
   - `volume`: Jika ada di frontmatter, gunakan. Jika tidak ada, biarkan `null` atau sesuaikan dengan argumen volume buku.
   - `status`: Default ke `'published'` saat diimpor ke Celeslib agar langsung dapat dibaca oleh pengguna publik.
2. **Body Stripping**:
   - Baris heading judul awal (`# Bab X: Judul` atau `# Chapter X: Judul`) **WAJIB dihapus**.
   - Frontmatter blok `--- ... ---` **WAJIB dibuang**.
3. **HTML Transformation**:
   - Pisahkan teks berdasarkan jeda antar paragraf (`\n{2,}`).
   - Bungkus setiap paragraf dengan tag `<p>...</p>`.
   - Ganti jeda baris tunggal di dalam satu paragraf dengan `<br>`.
   - Konversi format inline:
     - `***teks***` -> `<strong><em>teks</em></strong>`
     - `**teks**` -> `<strong>teks</strong>`
     - `*teks*` -> `<em>teks</em>`
   - Pertahankan tanda petik (`"..."`), elipsis (`……` / `...`), dan kata ganti ilahi (misal: `'<strong>Dia</strong>'`, `'<strong>Ia</strong>'`).

---

## 3. Skema Basis Data Celeslib (`chapters` & `novels`)

### A. Tabel `chapters`
| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | `uuid` | Ya | Primary Key (auto-generated jika insert baru) |
| `novel_id` | `uuid` | Ya | Foreign Key ke `novels.id` |
| `chapter_number` | `numeric` | Ya | Nomor bab (misal: `1`, `2`, `10.5`) |
| `title` | `text` | Ya | Judul bab bersih (tanpa awalan `Bab X:`) |
| `volume` | `text` | Tidak | Nama volume (misal: `Volume 01` atau `null`) |
| `content` | `text` | Ya | Konten HTML bersih dibungkus tag `<p>` |
| `status` | `text` | Ya | `'published'` atau `'draft'` |
| `is_premium` | `boolean` | Ya | Default `false` |
| `created_at` | `timestamptz` | Ya | Timestamp pembuatan |

### B. Aturan Sinkronisasi Tabel `novels`
Setiap kali ada penambahan atau pembaruan bab pada novel, tabel `novels` **WAJIB** disinkronkan:
```sql
UPDATE novels SET
  chapter_count = (SELECT COUNT(*) FROM chapters WHERE novel_id = $1 AND status = 'published'),
  latest_chapter_number = (SELECT COALESCE(MAX(chapter_number), 0) FROM chapters WHERE novel_id = $1 AND status = 'published'),
  updated_at = NOW()
WHERE id = $1;
```

---

## 4. Metode Impor yang Tersedia

### Metode 1: Skrip Otomatisasi CLI (Sangat Direkomendasikan untuk Agen)
Gunakan skrip CLI bawaan repositori: `scripts/import-chapters.mjs`.

Skrip ini berjalan secara native dengan Node.js 22+, memuat `.env`, membaca berkas Markdown, membersihkan heading redundant, memformat HTML, melakukan batch insert dalam chunk 50 bab, menangani upsert (mencegah duplikat), dan menyinkronkan statistik novel secara otomatis.

#### Perintah Penggunaan:
1. **Dry-Run (Verifikasi tanpa menulis ke database)**:
   ```bash
   node --env-file=.env scripts/import-chapters.mjs --book "Reverend Insanity" --from 1 --to 10 --dry-run
   ```

2. **Impor Rentang Bab Tertentu**:
   ```bash
   node --env-file=.env scripts/import-chapters.mjs --book "Reverend Insanity" --from 1 --to 50
   ```

3. **Impor Seluruh Bab yang Tersedia**:
   ```bash
   node --env-file=.env scripts/import-chapters.mjs --book "Reverend Insanity" --all
   ```

4. **Impor dengan Volume Kustom**:
   ```bash
   node --env-file=.env scripts/import-chapters.mjs --book "Lord Of The Mysteries Volume 1" --all --volume "Volume 01"
   ```

5. **Spesifikasi Novel Tertentu via Slug/ID**:
   ```bash
   node --env-file=.env scripts/import-chapters.mjs --book "Reverend Insanity" --novel "reverend-insanity" --all
   ```

### Metode 2: Web Admin Batch Studio (`BatchChapterStudio.astro`)
- Akses via browser: `/admin/novels/chapters/create?novel_id=<novel_id>&mode=batch`
- Opsi input:
  1. Multi-file upload (`.md` / `.txt`).
  2. Paste teks massal dengan delimiter.
  3. JSON Array Import:
     ```json
     [
       {
         "chapter_number": 1,
         "title": "Judul Bab",
         "volume": "Volume 01",
         "status": "published",
         "content": "<p>Isi bab...</p>"
       }
     ]
     ```

### Metode 3: Batch API Endpoint (`POST /api/admin/chapters/batch`)
- Endpoint: `/api/admin/chapters/batch`
- Header: `Content-Type: application/json`
- Autentikasi: Memerlukan sesi admin Clerk aktif.
- Payload:
  ```json
  {
    "novel_id": "9aa40b76-4af0-4cd9-a059-9444371b5af6",
    "chapters": [
      {
        "chapter_number": 1,
        "title": "Hati Iblis Tak Pernah Menyesal Bahkan dalam Kematian",
        "volume": null,
        "status": "published",
        "content": "<p>Isi bab...</p>",
        "is_premium": false
      }
    ]
  }
  ```

---

## 5. Protokol Kerja Agen (Step-by-Step Workflow)

Ketika pengguna memberikan instruksi untuk mengimpor bab terjemahan:

1. **Langkah 1: Identifikasi Novel Target**
   - Cari baris novel di tabel `novels` Supabase berdasarkan judul atau slug.
   - Ambil `id`, `slug`, `chapter_count`, dan `latest_chapter_number`.

2. **Langkah 2: Periksa Direktori Sumber**
   - Verifikasi keberadaan direktori `/home/marenyole/Books/Translation/[Book Name]/chapters/`.
   - Hitung berkas `chapter-*.md` yang tersedia dan abaikan `_index.md`.

3. **Langkah 3: Tentukan Rentang Bab**
   - Jika pengguna meminta seluruh bab: gunakan flag `--all`.
   - Jika pengguna meminta rentang bab (misal: bab 1 sampai 50): gunakan `--from 1 --to 50`.
   - Jika novel sudah memiliki bab di DB: mulai dari `latest_chapter_number + 1` kecuali pengguna meminta re-import.

4. **Langkah 4: Jalankan Skrip Impor**
   - Jalankan perintah:
     ```bash
     node --env-file=.env scripts/import-chapters.mjs --book "[Book Name]" --from [start] --to [end]
     ```
   - Pastikan chunking (maksimal 50 baris per query) diterapkan untuk menjaga batas payload Supabase.

5. **Langkah 5: Verifikasi Hasil Impor**
   - Periksa apakah `chapter_count` dan `latest_chapter_number` pada `novels` telah bertambah sesuai jumlah bab yang diimpor.
   - Periksa satu sampel bab di endpoint pembaca (`/read/[chapter_id]`) untuk memastikan format teks dan heading bersih tanpa duplikasi.

6. **Langkah 6: Pelaporan ke Pengguna**
   - Laporkan jumlah bab yang berhasil diimpor, rentang bab, dan status novel.
   - Patuhi aturan komunikasi: **Dilarang menggunakan emote atau emoji**. Gunakan plain text atau bullet points.

---

## 6. Guardrails & Pantangan Keras

- **JANGAN MENGHAPUS BERKAS MARKDOWN SUMBER**: Berkas Markdown di `/home/marenyole/Books/Translation/` adalah arsip permanen novel yang telah diterjemahkan. Berbeda dengan raw `.json` di `/home/marenyole/Books/` yang dihapus setelah diterjemahkan, berkas `.md` terjemahan **TIDAK BOLEH** dihapus saat atau setelah proses impor.
- **STRICT CLIENT SEPARATION**: Operasi impor wajib menggunakan `supabaseAdmin` (`SUPABASE_SERVICE_ROLE_KEY`). Jangan pernah menggunakan client anonim (`supabase`) untuk proses batch insert atau bypass RLS.
- **NO EMOJIS / EMOTES**: Jangan mencantumkan emoji atau emotikon apa pun di kode, komentar, output terminal, maupun respons ke pengguna.
- **HAPUS REDUNDANT TITLE HEADING**: Jangan biarkan baris `# Bab ...` lolos ke dalam kolom `content` di basis data.
