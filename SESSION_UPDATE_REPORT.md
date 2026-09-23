# Laporan Pembaruan & Perbaikan Sistem (Update Report)
**Status:** Selesai (Completed)
**Peran Saat Ini:** Project Manager

Berikut adalah ringkasan dari semua masalah yang telah diinvestigasi dan diselesaikan pada sesi ini. Kode telah di-commit dan di-push ke branch `main`.

## 1. Perbaikan Antarmuka Pengguna (UI)
* **Navbar:** Menghapus teks "CELESLIB" yang berada di sebelah logo pada file `src/components/ui/Navbar.astro` sehingga tampilan navbar menjadi lebih bersih (hanya logo).
* **Homepage:** Memodifikasi urutan *section* pada halaman utama (`src/pages/index.astro`). Bagian **Popular** kini diletakkan di atas bagian **Update** sesuai dengan permintaan.

## 2. Perbaikan Fungsionalitas Halaman Baca (Read Page)
* **Bug Modals (Vote, Report, & Premium):** Mengatasi masalah di mana tombol aksi tidak berfungsi. 
  * *Penyebab:* Penggunaan `<script is:inline define:vars="...">` bentrok dengan fitur *Astro View Transitions*, menyebabkan deklarasi variabel global berulang (*SyntaxError*) saat berpindah halaman.
  * *Solusi:* Merombak arsitektur pengiriman data dari *server* ke *client* menggunakan atribut `data-*` pada tag `<article>`. Seluruh *event listener* dirapikan dan dijalankan pada `DOMContentLoaded` maupun `astro:page-load`.
* **CI Build Failure:** Memperbaiki insiden saat proses *build* gagal di CI (*The symbol "article" has already been declared*) dengan menghapus duplikasi deklarasi variabel di dalam file `src/pages/read/[id].astro`.

## 3. Perbaikan Sistem Komentar
* **Komentar Gagal Diunggah:** Memperbaiki sistem komentar React (`CommentSectionIsland`) yang sebelumnya kehilangan konteks novel. 
  * *Solusi:* Menambahkan *props* `novelId={chapter.novels?.id}` yang sempat terlewat saat komponen dipanggil di halaman baca.

## 4. Perbaikan Payment Gateway (Bayar.gg)
* **Error 400 saat Checkout:** 
  * *Penyebab 1:* Payload mengirimkan parameter `payment_method: 'gopay_qris'` yang belum tentu aktif/diterima oleh sisi *merchant* Bayar.gg.
  * *Penyebab 2:* API Bayar.gg menolak URL *webhook* (`callback_url`) yang menggunakan protokol HTTP (*localhost*).
  * *Solusi:* Menghapus paksaan metode pembayaran agar user bisa memilih sendiri di halaman *checkout*, serta menambahkan injeksi URL *webhook dummy* HTTPS khusus untuk lingkungan *local development*.

## 5. Stabilitas Lingkungan Cloudflare (Dev & Prod)
* **Error `validateOptions` pada Local Dev:**
  * *Penyebab:* Adanya bug di simulator Cloudflare Worker (`workerd`) Vite saat membaca *Rate Limiter binding* yang menggunakan import statis `cloudflare:workers`.
  * *Solusi:* Mengubah cara pembacaan *binding* di `src/middleware.ts` menggunakan standar Astro `context.locals.runtime.env`.
* **Insiden HTTP 500 di Production:**
  * Sempat terjadi insiden API *crash* karena modul utilitas (`src/lib/supabase.ts`) kehilangan akses ke *environment variables* saat metode pembacaan diubah.
  * *Solusi:* Secara hati-hati mengembalikan *import* statis `cloudflare:workers` khusus pada layer utilitas yang berjalan di backend untuk memastikan *secrets* (`SUPABASE_SERVICE_ROLE_KEY`) dapat dibaca dengan aman di *production*.

## 6. Rencana Tertunda (Pending Action)
* **Cover Manga Hilang (Hotlink Protection 403):** 
  * Server `cdn.mangaupdates.com` menolak menampilkan gambar jika dipanggil dari domain eksternal. 
  * *Tindakan Selanjutnya:* Diperlukan pembuatan dan pengeksekusian *script* migrasi untuk mengunduh gambar-gambar tersebut dan mengunggahnya ke Cloudflare R2 Celeslib. (Akan dieksekusi berdasarkan arahan selanjutnya).
