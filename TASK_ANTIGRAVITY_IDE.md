# 📋 TASK LIST: DEVELOPER (ANTIGRAVITY IDE & DASHBOARD)
> **PIC**: Jusuf (Developer)  
> **Workspace**: Antigravity IDE, Browser & Cloud Dashboards  
> **Status**: In Progress  

Dokumen ini berisi daftar tugas operasional, konfigurasi akun pihak ketiga, testing UI/UX, dan keputusan produk yang **wajib dilakukan oleh kamu** secara langsung (karena memerlukan otorisasi akun, kartu, atau pengujian manual).

---

## 🛑 FASE 0: Keamanan & Kebijakan RLS (Review & Approve)
Sebelum AI mengeksekusi SQL penguncian RLS:
- [ ] **Review SQL Migration RLS** yang disiapkan oleh AI di `TASK_AI_AGENT.md`.
- [ ] **Verifikasi Role di Clerk / Supabase**: Pastikan akun kamu sendiri memiliki role `admin` di tabel `profiles` agar tidak terkunci saat RLS diaktifkan.
- [ ] Berikan konfirmasi kepada AI untuk mengeksekusi script migrasi SQL ke database Supabase.

---

## ☁️ FASE 1: Setup Cloudflare R2 & CDN Subdomain
AI tidak bisa mengaktifkan R2 karena membutuhkan billing verification di akun Cloudflare kamu.
- [ ] **Aktivasi Cloudflare R2**:
  1. Login ke [Cloudflare Dashboard](https://dash.cloudflare.com/).
  2. Buka menu **R2 Object Storage** di sidebar kiri.
  3. Klik tombol **Enable R2** (isi metode pembayaran jika diminta; tier gratis mencakup 10 GB storage dan 10 juta request/bulan tanpa biaya bandwidth).
- [ ] **Buat Bucket R2**:
  - Nama bucket: `celeslib-assets`
  - Lokasi: Automatic / WNAM / APAC
- [ ] **Hubungkan Custom Subdomain ke R2**:
  1. Di dalam settings bucket `celeslib-assets`, pilih tab **Settings** -> **Public Access**.
  2. Klik **Connect Domain**.
  3. Masukkan subdomain: `cdn.celeslib.cloud` (atau `assets.celeslib.cloud`).
  4. Konfirmasi penambahan DNS record otomatis oleh Cloudflare.

---

## 🔐 FASE 2: Clerk Auth Metadata & Domain Optimization
- [ ] **Sinkronisasi Role Author/Admin di Clerk**:
  - Buka Clerk Dashboard -> **User Management** -> Buka akunmu.
  - Masukkan ke `publicMetadata`: `{ "role": "admin" }`.
  - Ini akan memungkinkan JWT token Clerk langsung membawa role tanpa perlu menembak Supabase `profiles` setiap kali kamu membuka dashboard.
- [ ] **Review Halaman Auth / Login**:
  - Cek alur redirect setelah login: apakah diarahkan ke `/` atau `/author` sesuai status user.

---

## 🎨 FASE 3: UI/UX Testing di Antigravity IDE
Setelah AI selesai merapikan query dan backend:
- [ ] **Jalankan Development Server**:
  ```bash
  npm run dev
  ```
- [ ] **Test Halaman Utama (`/`)**:
  - Periksa kecepatan render Hero Carousel dan daftar update novel.
  - Pastikan tidak ada layout shift atau gambar pecah.
- [ ] **Test Halaman Baca (`/read/[id]`)**:
  - Buka novel bab 1, klik **Bab Selanjutnya** dan **Bab Sebelumnya**.
  - Pastikan tombol navigasi akurat dan tidak ada lag saat berpindah bab.
  - Uji kirim komentar baru: pastikan komentar langsung muncul tanpa error.
- [ ] **Test Upload Cover Novel**:
  - Buka `/author/new-novel`.
  - Coba upload file gambar (JPG/PNG/WebP) lewat uploader baru.
  - Pastikan file tersimpan di R2 dan tampil dengan URL `cdn.celeslib.cloud/...`.
- [ ] **Test Fitur Pencarian (`/search`)**:
  - Coba cari judul novel dengan kata kunci sebagian (misal: "shad" untuk "Shadow").
  - Filter genre via checkbox.

---

## 📚 FASE 4: Kurasi Konten Awal
Website pembaca novel dinilai dari kontennya, bukan hanya kodenya.
- [ ] Siapkan minimal 3 judul novel contoh yang rapi.
- [ ] Tiap novel memiliki:
  - Sinopsis yang menarik dan tag genre yang valid.
  - Cover berkualitas tinggi (rasio 2:3 atau 3:4, ukuran di bawah 500KB).
  - Minimal 3–5 bab terbit agar pembaca bisa merasakan flow navigasi bab.

---

## 🚀 FASE 5: Pre-Flight Production Checklist
Sebelum mengumumkan domain `celeslib.cloud` ke teman atau komunitas:
- [ ] [ ] RLS Supabase aktif 100% pada semua tabel.
- [ ] [ ] Anon key tidak bisa menjalankan UPDATE/DELETE liar dari console browser.
- [ ] [ ] Build production lolos tanpa warning fatal (`npm run build`).
- [ ] [ ] Custom domain R2 `cdn.celeslib.cloud` aktif dan memuat gambar dengan status 200 OK.
