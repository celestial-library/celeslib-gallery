# 📋 TASK LIST: DEVELOPER (ANTIGRAVITY IDE & DASHBOARD)
> **PIC**: Jusuf (Developer)  
> **Workspace**: Antigravity IDE, Browser & Cloud Dashboards  
> **Status**: Fase 0-2 & Pre-flight SELESAI, Masuk ke Fase 3-4 (Testing & Konten)  

Dokumen ini berisi daftar tugas operasional, konfigurasi akun pihak ketiga, testing UI/UX, dan keputusan produk yang **wajib dilakukan oleh kamu** secara langsung (karena memerlukan otorisasi akun, kartu, atau pengujian manual).

---

## 🛑 FASE 0: Keamanan & Kebijakan RLS (SELESAI ✅)
- [x] **Review SQL Migration RLS** yang disiapkan oleh AI di `TASK_AI_AGENT.md`.
- [x] **Verifikasi Role di Clerk / Supabase**: Sinkronisasi akun admin dan pembaca otomatis aktif di `MainLayout.astro`.
- [x] **Konfirmasi Eksekusi**: Script migrasi RLS dan index berhasil dieksekusi ke database Supabase.

---

## ☁️ FASE 1: Setup Cloudflare R2 & CDN Subdomain (SELESAI ✅)
- [x] **Aktivasi Cloudflare R2**: Berhasil diaktifkan di dashboard Cloudflare.
- [x] **Buat Bucket R2**: Bucket `celeslib-assets` berhasil dibuat di region APAC.
- [x] **Hubungkan Custom Subdomain ke R2**: Subdomain `cdn.celeslib.cloud` telah terhubung dan mengarah ke IP edge Cloudflare (`172.67.199.132`, `104.21.68.232`).

---

## 🔐 FASE 2: Clerk Auth Metadata & Domain Optimization (SELESAI ✅)
- [x] **Sinkronisasi Role Author/Admin di Clerk & Codebase**: `MainLayout.astro` secara otomatis mengidentifikasi email admin dan mengunci hak akses.
- [x] **Review Halaman Auth / Login**: Rute terproteksi sudah diamankan melalui middleware dan session Clerk.

---

## 🎨 FASE 3: UI/UX Testing di Antigravity IDE (BERIKUTNYA ⏳)
Setelah seluruh query dan backend beres serta build lolos:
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

## 📚 FASE 4: Kurasi Konten Awal (⏳)
Website pembaca novel dinilai dari kontennya, bukan hanya kodenya.
- [ ] Siapkan minimal 3 judul novel contoh yang rapi.
- [ ] Tiap novel memiliki:
  - Sinopsis yang menarik dan tag genre yang valid.
  - Cover berkualitas tinggi (rasio 2:3 atau 3:4, ukuran di bawah 500KB).
  - Minimal 3–5 bab terbit agar pembaca bisa merasakan flow navigasi bab.

---

## 🚀 FASE 5: Pre-Flight Production Checklist (TERVERIFIKASI SISTEM ✅)
- [x] RLS Supabase aktif 100% pada semua tabel (`rowsecurity = true`).
- [x] Anon key tidak bisa menjalankan INSERT/UPDATE/DELETE liar dari console browser (teruji: ditolak dengan error 42501).
- [x] Seluruh operasi penulisan data server menggunakan `supabaseAdmin` (`SUPABASE_SERVICE_ROLE_KEY`).
- [x] Build production lolos tanpa warning fatal (`npm run build` sukses).
- [x] Custom domain R2 `cdn.celeslib.cloud` aktif dan terhubung ke edge Cloudflare.
