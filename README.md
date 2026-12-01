# Kopsika UNSIKA Platform

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.1-06b6d4?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_17-3ecf8e?logo=supabase)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel_sin1-black?logo=vercel)](https://kopsika-unsika.vercel.app)

Platform digital terpadu **Koperasi Mahasiswa Universitas Singaperbangsa Karawang (Kopsika UNSIKA)** yang menggabungkan **Toko Daring & Pre-Order Mahasiswa**, **Pembayaran Digital Xendit (Sandbox)**, **Portal Anggota**, **Kasir POS Desktop**, **Manajemen Inventaris Real-Time**, serta **Laporan & Distribusi SHU Pengurus** dalam satu basis data PostgreSQL terpusat.

- **Aplikasi Live:** [https://kopsika-unsika.vercel.app](https://kopsika-unsika.vercel.app)
- **Repositori:** [https://github.com/Brain-Super-RY/kopsika-unsika](https://github.com/Brain-Super-RY/kopsika-unsika)
- **Region Deployment:** Vercel Singapore (`sin1`) + Supabase Singapore (`ap-southeast-1`)

---

## Daftar Isi

- [Arsitektur Sistem](#arsitektur-sistem)
- [Tech Stack](#tech-stack)
- [Fitur Utama per Peran](#fitur-utama-per-peran)
- [Peta Route Halaman & API Endpoints](#peta-route-halaman--api-endpoints)
- [Basis Data & Keamanan](#basis-data--keamanan)
- [Struktur Repositori](#struktur-repositori)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Pengujian & Quality Gates](#pengujian--quality-gates)
- [Akun Demo (Mode Sandbox)](#akun-demo-mode-sandbox)
- [Deployment & Tim Pengembang](#deployment--tim-pengembang)

---

## Arsitektur Sistem

```mermaid
flowchart LR
  Browser["Browser / PWA<br/>(Pelanggan, Anggota, Kasir, Admin)"]
  Proxy["Next.js 16 Proxy<br/>(src/proxy.ts: Auth & RBAC)"]
  App["Next.js 16 App Router<br/>(SSR Pages + 13 API Route Handlers)"]
  Supa["Supabase Singapore (ap-southeast-1)<br/>PostgreSQL 17, RLS, PL/pgSQL RPC, Realtime, Storage, pg_cron"]
  Xendit["Xendit API (Mode Sandbox)<br/>Dynamic QRIS, Invoice E-Wallet, Webhook"]

  Browser -->|HTTPS| Proxy --> App
  App -->|SSR / RPC / RLS| Supa
  Browser <-->|Realtime WebSocket| Supa
  App <-->|Create QR/Invoice & Webhook| Xendit
```

Seluruh daftar produk, harga, dan stok diambil langsung dari tabel `public.products` di Supabase (SSR `force-dynamic` + Supabase Realtime). Perhitungan total tagihan dan pengurangan stok dilakukan di server melalui fungsi PostgreSQL atomik, bukan di browser.

---

## Tech Stack

| Lapisan | Teknologi | Peran di Repositori |
| --- | --- | --- |
| **Framework & UI** | Next.js 16 (App Router), React 19, TypeScript 5.7 | SSR halaman per route group, API Route Handlers, dan type-safety penuh |
| **Styling & Tema** | Tailwind CSS v4.1 (`@theme` di `src/app/globals.css`) | Token desain *Warm Gold* Kopsika & tata letak responsif mobile/desktop |
| **Backend & DB** | Supabase (PostgreSQL 17, Auth, Storage, Realtime, `pg_cron`) | Penyimpanan relasional, autentikasi, RLS 4 peran, dan sinkronisasi stok live |
| **Payment Gateway** | Xendit API (Mode Sandbox) | Dynamic QRIS on-page, Invoice e-wallet (OVO, DANA, ShopeePay), & webhook |
| **Dokumen & QR** | Generator PDF 1.4 internal (`src/lib/pdfReport.ts`), `qrcode` | Ekspor rekap penjualan PDF/CSV, struk bukti pesanan A4, dan QRIS SVG/PNG |
| **PWA** | Web App Manifest (`src/app/manifest.ts`) & `public/sw.js` | Instalasi aplikasi di perangkat mobile maupun desktop |
| **Testing** | Node Test Runner (`node --test`), TypeScript, ESLint 9 | 17 unit test logika bisnis & 10 integration/concurrency test API + DB |

---

## Fitur Utama per Peran

### 1. Pelanggan & Anggota Koperasi (`/`, `/katalog`, `/keranjang`, `/pesanan`, `/akun`)
- **Toko Daring & Pre-Order:** Katalog dengan pencarian, filter kategori (`ATK`, `Merchandise`, `Kebutuhan Kuliah`), detail produk + pilihan varian ukuran, serta pembaruan stok real-time.
- **Keranjang Terisolasi per Akun:** Disimpan dengan kunci `kopsika_cart_v2_<userId>` dan otomatis dibersihkan saat logout; wajib login sebelum checkout dan menyinkronkan harga/stok terbaru dari database.
- **Pembayaran Digital:** Dynamic QRIS native Xendit Sandbox langsung di `/pembayaran/[id]`, tautan Invoice untuk e-wallet, batas waktu 15 menit dengan auto-expire (`pg_cron`), serta tombol simulasi konfirmasi Sandbox.
- **Pelacakan, Batal Mandiri & Struk PDF:** Timeline progres pesanan real-time, pembatalan mandiri untuk status `menunggu_pembayaran`/`dibayar` (stok otomatis kembali), serta unduh bukti pesanan PDF A4.
- **Portal Akun & Keanggotaan (`/akun`):**
  - `pelanggan`: Melihat riwayat pesanan, mengubah profil (`nama`, `NIM`, `HP`), ganti/reset kata sandi, serta mengajukan aktivasi menjadi **Anggota Koperasi**.
  - `anggota`: Mendapatkan seluruh fitur pelanggan ditambah mutasi **Poin Loyalitas** (`1` poin per `Rp10.000`) dan grafik **Estimasi SHU** per tahun buku.

### 2. Kasir POS (`/kasir`)
- **Kasir Gerai Fisik:** Pencarian produk nama/SKU + dukungan barcode scanner (`Enter`), pintasan keyboard (`F2`, `F4`, `F8`, `F9`), dan identifikasi anggota via NIM atau kode anggota (`ANG-UNSIKA-...`).
- **Struk Thermal & Antrean Offline:** Cetak struk `58mm`/`80mm` dan antrean lokal idempoten saat koneksi terputus yang otomatis dapat disinkronkan ulang.
- **Antrean Pre-Order & Notifikasi Live:** Filter status pesanan online/pre-order (`dibayar`, `diproses`, `siap_diambil`, `selesai`, `dibatalkan`) plus notifikasi & suara real-time saat ada pesanan online yang baru dibayar.

### 3. Admin / Pengurus (`/admin`, `/admin/inventaris`, `/admin/anggota`, `/admin/shu`)
- **Dashboard Ringkasan (`/admin`):** Statistik transaksi harian, grafik tren omzet 7 hari terakhir (zona waktu WIB), daftar produk stok menipis, dan pesanan terbaru.
- **Inventaris (`/admin/inventaris`):** CRUD produk, unggah foto ke Supabase Storage (validasi *magic bytes* JPEG/PNG/WebP maks. 2 MB), penyesuaian stok dengan *optimistic locking* (`HTTP 409`), dan tabel log audit mutasi stok.
- **Anggota & Poin (`/admin/anggota`):** Pencarian, filter peran/status, penyesuaian poin anggota, serta persetujuan/penolakan pengajuan aktivasi anggota (`membership_requests`).
- **SHU & Laporan (`/admin/shu`):** Kalkulator pembagian SHU proporsional tahunan (rekonsiliasi pembulatan ke kontributor tertinggi) dan ekspor laporan penjualan CSV (UTF-8 BOM aman injeksi formula) serta PDF multi-halaman.

---

## Peta Route Halaman & API Endpoints

### Halaman Aplikasi (`src/app/`)

| Route | Akses | Deskripsi |
| --- | --- | --- |
| `/` & `/katalog` | Publik | Beranda & katalog produk aktif dengan stok real-time |
| `/produk/[id]` | Publik | Detail produk, pilihan varian, dan tombol tambah ke keranjang |
| `/login` & `/reset-password` | Publik | Autentikasi, registrasi (`pelanggan`), lupa/ubah sandi, & demo login |
| `/keranjang` | Login | Rekonsiliasi keranjang dengan DB dan pembuatan pesanan online |
| `/pembayaran/[id]` | Pemilik / Staf | Halaman QRIS / Invoice Xendit Sandbox & status pembayaran |
| `/pesanan` | Login | Pelacakan status pesanan, batal mandiri, & unduh struk PDF A4 |
| `/akun` | Login | Portal profil, pengajuan anggota, poin loyalitas, & estimasi SHU |
| `/kasir` | `kasir`, `admin` | Modul Kasir POS desktop, antrean offline, & antrean pre-order |
| `/admin`, `/admin/inventaris`, `/admin/anggota`, `/admin/shu` | `admin` | Dashboard pengurus, inventaris, keanggotaan, SHU, & laporan |

### Backend API Route Handlers (`src/app/api/`)

| Endpoint | Method | Akses | Fungsi Utama |
| --- | --- | --- | --- |
| `/api/orders` | `POST` | Login aktif | Membuat order online atomik (`create_online_order`) + Xendit QR/Invoice |
| `/api/orders/[id]/cancel` | `POST` | Pemilik order | Membatalkan pesanan & memulihkan stok (`cancel_own_order`) |
| `/api/orders/[id]/receipt` | `GET` | Pemilik / Staf | Mengunduh struk bukti pesanan PDF A4 |
| `/api/payments/callback` | `POST` | Xendit / Pemilik | Verifikasi webhook `x-callback-token` atau simulasi konfirmasi Sandbox |
| `/api/account/profile` | `PATCH` | Login aktif | Memperbarui `full_name`, `nim`, dan `phone` milik sendiri |
| `/api/membership-requests` | `POST` | `pelanggan` aktif | Mengajukan aktivasi keanggotaan (`submit_membership_request`) |
| `/api/pos/orders` | `POST` | `kasir`, `admin` | Mencatat transaksi POS Tunai/QRIS (`create_pos_order`) |
| `/api/pos/orders/[id]/status` | `PATCH` | `kasir`, `admin` | Mengubah progres status pesanan (`update_order_status`) |
| `/api/pos/members` | `GET` | `kasir`, `admin` | Mencari anggota aktif berdasarkan NIM atau `member_code` |
| `/api/admin/inventory/stock` | `POST` | `admin` aktif | Menyesuaikan stok dengan *optimistic locking* (`expected_stock`) |
| `/api/admin/membership-requests/[id]` | `PATCH` | `admin` aktif | Menyetujui/menolak aktivasi anggota (`review_membership_request`) |
| `/api/admin/products/upload` | `POST` | `admin` aktif | Mengunggah foto produk ke Supabase Storage (`product-images`) |
| `/api/admin/reports/export` | `GET` | `admin` aktif | Mengekspor laporan penjualan periode tertentu ke CSV atau PDF |

---

## Basis Data & Keamanan

- **10 Tabel Skema `public` (12 Migrasi SQL di `supabase/migrations/`):**
  `profiles` (relasi 1:1 `auth.users`), `products`, `orders`, `order_items`, `payments`, `inventory_logs`, `point_ledger`, `shu_periods`, `shu_distributions`, dan `membership_requests`.
- **Proteksi Konkurensi & Anti-Stok Negatif:**
  - Fungsi RPC `SECURITY DEFINER` mengunci baris produk (`SELECT ... FOR UPDATE`) secara berurutan berdasarkan UUID untuk mencegah *race condition* maupun *AB-BA deadlock* saat checkout online dan kasir berjalan bersamaan.
  - Penyesuaian stok admin menggunakan `expected_stock` (*optimistic lock*, mengembalikan `HTTP 409` jika stok berubah).
- **Keamanan Berlapis:**
  - `src/proxy.ts` menyegarkan sesi cookie HTTP-only dan memblokir akses `/kasir`, `/admin`, `/keranjang`, `/pesanan`, `/akun` yang tidak berhak.
  - Row Level Security (RLS) aktif di seluruh tabel; akses RPC sensitif dicabut dari role `anon`.
  - Verifikasi webhook menggunakan perbandingan *constant-time* (`timingSafeEqual`).
  - Header keamanan HTTP (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`) dikonfigurasi di [next.config.ts](next.config.ts).

---

## Struktur Repositori

```text
stitch_kopsika_unsika_platform/
├── docs/                               # Dokumentasi PRD (PRD.md) & laporan pengujian (TESTING_REPORT.md)
├── public/
│   ├── images/                         # Aset gambar produk & banner
│   └── sw.js                           # Service Worker shell cache untuk PWA
├── supabase/
│   ├── migrations/                     # 12 migrasi SQL (skema, RLS, RPC atomik, Xendit, pg_cron)
│   └── seed.sql                        # Data seed katalog produk & tahun buku SHU
├── src/
│   ├── app/                            # Next.js 16 App Router (pages, layouts, manifest, & API routes)
│   │   ├── (auth)/                     # /login & /reset-password
│   │   ├── (shop)/                     # /, /katalog, /produk/[id], /keranjang, /pembayaran/[id], /pesanan
│   │   ├── (member)/akun/              # /akun (portal pelanggan & anggota)
│   │   ├── (pos)/kasir/                # /kasir (POS desktop & antrean pre-order)
│   │   ├── (admin)/admin/              # /admin, /admin/inventaris, /admin/anggota, /admin/shu
│   │   └── api/                        # 13 Route Handlers REST API
│   ├── components/
│   │   ├── layout/                     # MobileShell, KasirShell, AdminShell, PwaRegistrar
│   │   └── ui/                         # KopsikaLogo, StatusBadge, QrCodeSvg
│   ├── features/                       # Modul domain: admin, auth, cart, catalog, inventory,
│   │                                   # members, orders, payments, pos, shu
│   ├── lib/                            # constants.ts, utils.ts, kopsika.ts, pdfReport.ts,
│   │                                   # server-validation.ts, supabase/{client,server,admin,config}.ts
│   ├── types/                          # database.types.ts (definisi tipe skema PostgreSQL)
│   └── proxy.ts                        # Proteksi sesi & RBAC per route (konvensi middleware Next.js 16)
├── tests/
│   └── e2e-integration.test.ts         # 10 skenario integration, RBAC, & concurrency test
├── .env.example                        # Template variabel lingkungan
├── next.config.ts                      # Konfigurasi image & HTTP security headers
└── vercel.json                         # Pin deployment Vercel ke region sin1
```

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js `v20+` (dikembangkan dengan `v24.22.1`) dan `npm`
- Proyek Supabase (atau Supabase CLI) dengan migrasi dari `supabase/migrations/` dan `supabase/seed.sql`

### Langkah Instalasi

```bash
git clone https://github.com/Brain-Super-RY/kopsika-unsika.git
cd kopsika-unsika
npm install
cp .env.example .env.local
# Isi kredensial Supabase & (opsional) Xendit Sandbox pada .env.local
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

### Variabel Lingkungan (`.env.example`)

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Ya | Publishable / anon key Supabase untuk client & SSR |
| `SUPABASE_SERVICE_ROLE_KEY` | Opsional lokal | Kunci server-only khusus callback webhook pembayaran (wajib untuk webhook Xendit) |
| `XENDIT_SECRET_KEY` | Opsional | Secret key Xendit Sandbox/Live (`xnd_development_...`) |
| `XENDIT_WEBHOOK_TOKEN` | Opsional | Token verifikasi header `x-callback-token` dari Xendit |
| `PAYMENT_WEBHOOK_SECRET` | Opsional | Secret opsional `x-webhook-secret` untuk callback internal |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Opsional | Default `true`; set `false` saat go-live untuk menyembunyikan tombol Akun Demo di `/login` |

---

## Pengujian & Quality Gates

```bash
npx tsc --noEmit          # Pemeriksaan tipe TypeScript
npm run lint              # Pemeriksaan ESLint 9
npm test                  # 17 unit test logika bisnis (src/lib/__tests__/kopsika.test.ts)
npm run test:integration  # 10 integration & concurrency test (tests/e2e-integration.test.ts)
npm run build             # Build produksi Next.js
```

> Catatan: `npm run test:integration` memerlukan `.env.local` yang terhubung ke instance Supabase dan server Next.js aktif (`http://127.0.0.1:3000` atau `E2E_BASE_URL`).

---

## Akun Demo (Mode Sandbox)

Seluruh akun demo menggunakan kata sandi **`Kopsika2026!`**:

| Peran | Email | Hak Akses Utama |
| --- | --- | --- |
| **Pelanggan** | `rina.pelanggan@unsika.ac.id` | Belanja toko daring, batal mandiri, struk PDF, & ajukan aktivasi anggota |
| **Anggota** | `siti.anggota@unsika.ac.id` | Belanja toko daring + akumulasi poin (`1` poin / `Rp10.000`) & estimasi SHU |
| **Kasir POS** | `budi.kasir@unsika.ac.id` | Kasir POS gerai, pencarian anggota, struk thermal, & antrean pre-order |
| **Admin** | `admin@unsika.ac.id` | Akses penuh dashboard, inventaris, keanggotaan, SHU, laporan, & POS |

---

## Deployment & Tim Pengembang

Push ke branch `main` di GitHub memicu build dan deployment otomatis ke Vercel (`kopsika-unsika`).

Proyek ini dikembangkan untuk mata kuliah **Rekayasa Perangkat Lunak** — Program Studi Informatika, Fakultas Ilmu Komputer, **Universitas Singaperbangsa Karawang (UNSIKA)**.
