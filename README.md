# Kopsika UNSIKA Platform

Platform digital resmi Koperasi Mahasiswa Universitas Singaperbangsa Karawang (Kopsika UNSIKA) — menyatukan Toko Daring & Pre-Order Mahasiswa, Pembayaran Digital Xendit, Portal Anggota, Kasir POS Desktop, Manajemen Inventaris Real-Time, serta Laporan & Distribusi SHU Pengurus dalam satu basis data terpusat.

- **URL Produksi:** https://kopsika-unsika.vercel.app
- **Deploy Region:** Vercel Singapore (`sin1`) + Supabase Singapore (`ap-southeast-1`)

## Teknologi Utama

- **Next.js 16 (App Router + TypeScript)** dengan Route Groups dan `src/proxy.ts` (konvensi middleware resmi Next.js 16)
- **React 19**
- **Tailwind CSS v4** dengan token desain *Warm Gold* melalui `@theme` di [src/app/globals.css](src/app/globals.css) (tanpa `tailwind.config.ts`)
- **Supabase** (Auth, PostgreSQL 17, Row-Level Security, Realtime, Storage, `pg_cron`, dan `SECURITY DEFINER` RPCs)
- **Xendit API (Sandbox)** untuk Dynamic QRIS on-page, Invoice e-wallet, dan verifikasi webhook
- **PWA Dasar** melalui [src/app/manifest.ts](src/app/manifest.ts) dan [public/sw.js](public/sw.js)

## Ringkasan Fitur

- **Toko Daring & Pre-Order:** Katalog & detail produk tersinkron real-time, isolasi keranjang per akun (`kopsika_cart_v2_<userId>`), wajib login sebelum checkout, pesan konflik stok sopan dengan aksi muat ulang stok, pelacakan status pesanan real-time, pembatalan pesanan `menunggu_pembayaran` oleh pembeli dengan pemulihan stok otomatis, serta unduh bukti pesanan PDF.
- **Pembayaran Digital:** Dynamic QRIS native Xendit langsung di halaman `/pembayaran/[id]`, Invoice redirect untuk e-wallet (OVO, DANA, ShopeePay), batas waktu 15 menit dengan auto-expire `pg_cron` dan callback `/api/payments/callback`.
- **Akun & Portal Anggota (`/login`, `/reset-password`, `/akun`):** RBAC 4 peran (`pelanggan`, `anggota`, `kasir`, `admin`), edit profil (`nama`, `NIM`, `HP`), ganti/lupa kata sandi, alur pengajuan aktivasi `Pelanggan Kampus` menjadi `Anggota Koperasi`, mutasi poin (`1` poin per `Rp10.000`), dan grafik estimasi SHU dinamis per tahun buku.
- **Kasir POS Desktop (`/kasir`):** Cari produk / barcode scanner (`Enter`), pintasan keyboard (`F2`, `F4`, `F8`, `F9`), lookup ID/NIM anggota, struk thermal `58mm`/`80mm`, antrean transaksi offline lokal dengan sinkronisasi otomatis, filter status antrean pre-order, serta notifikasi & suara real-time untuk pesanan online yang baru dibayar.
- **Panel Admin (`/admin`, `/admin/inventaris`, `/admin/anggota`, `/admin/shu`):** Dashboard ringkasan harian & tren 7 hari WIB, CRUD produk + upload foto tervalidasi magic-bytes, penyesuaian stok & batas minimum dengan optimistic lock (`409`), riwayat mutasi stok real-time, pencarian/filter daftar anggota & approval pengajuan keanggotaan, kalkulator distribusi SHU proporsional, serta ekspor laporan penjualan CSV dan PDF berdasarkan rentang tanggal.

## Struktur Folder

```text
kopsika-platform/
├── docs/                               # PRD & laporan pengujian
├── public/
│   ├── images/                         # Aset gambar produk & banner
│   └── sw.js                           # Service Worker shell cache PWA
├── supabase/
│   ├── migrations/                     # 12 migrasi SQL (skema, RLS, RPC, pg_cron)
│   └── seed.sql                        # Data seed produk & tahun buku SHU
├── src/
│   ├── app/                            # Next.js App Router (routing, layout, & API)
│   │   ├── manifest.ts                 # Web App Manifest (/manifest.webmanifest)
│   │   ├── (auth)/
│   │   │   ├── login/                  # Halaman masuk, daftar, & lupa sandi
│   │   │   └── reset-password/         # Pemulihan kata sandi
│   │   ├── (shop)/                     # Toko daring (/, /katalog, /produk/[id], /keranjang, /pembayaran/[id], /pesanan)
│   │   ├── (member)/akun/              # Portal anggota & pengaturan akun (/akun)
│   │   ├── (pos)/kasir/                # Dashboard kasir POS & antrean pre-order (/kasir)
│   │   ├── (admin)/admin/              # Panel admin (/admin, /admin/inventaris, /admin/anggota, /admin/shu)
│   │   └── api/                        # Route Handlers: orders, cancel, receipt PDF, payments/callback,
│   │                                   # account/profile, membership-requests, pos/*, admin/*
│   ├── features/                       # Modul domain per fitur (auth, catalog, cart, orders, payments, pos, inventory, members, shu, admin)
│   ├── components/
│   │   ├── ui/                         # Komponen UI reusable (KopsikaLogo, StatusBadge, QrCodeSvg)
│   │   └── layout/                     # Shell navigasi & registrasi PWA (MobileShell, KasirShell, AdminShell, PwaRegistrar)
│   ├── lib/                            # Konfigurasi Supabase, constants, server-validation, pdfReport, utils, barrel kopsika.ts
│   ├── types/                          # database.types.ts
│   └── proxy.ts                        # Proteksi sesi & RBAC per route (Next.js 16)
├── tests/                              # Pengujian integrasi API, RBAC, & concurrency (tests/e2e-integration.test.ts)
├── .env.example
└── vercel.json                         # Pin region ke sin1
```

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env.local   # Isi variabel Supabase & opsional Xendit
npm run dev
```

### Variabel Lingkungan (`.env.example`)

- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Konfigurasi publik Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` — Kunci server khusus webhook pembayaran (opsional lokal, wajib untuk callback Xendit).
- `XENDIT_SECRET_KEY` & `XENDIT_WEBHOOK_TOKEN` — Kredensial Xendit Sandbox/Production dan token verifikasi webhook (`x-callback-token`).
- `PAYMENT_WEBHOOK_SECRET` — Token opsional `x-webhook-secret` untuk callback internal.
- `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` — Set `false` saat rilis kampus untuk menyembunyikan tombol Akun Demo di `/login`.

### Skrip Pengujian & Build

- `npm test` — Unit test logika bisnis Kopsika (17 kasus: Rupiah, poin, SHU, status stok, CSV, PDF laporan & bukti pesanan, antrean offline POS, rekonsiliasi keranjang, validator, tanggal & tren WIB).
- `npm run test:integration` — Pengujian integrasi backend end-to-end (10 kasus: RBAC 4 peran, idempotency, race pembeli vs kasir, anti-deadlock multi-produk, optimistic lock `409`, keamanan upload & webhook, batal pesanan & approval anggota).
- `npx tsc --noEmit` — Pemeriksaan tipe TypeScript.
- `npm run lint` — Pemeriksaan ESLint.
- `npm run build` — Build produksi Next.js.

## Akun Demo (Sandi: `Kopsika2026!`)

| Peran | Email | Keterangan |
| --- | --- | --- |
| Pelanggan | `rina.pelanggan@unsika.ac.id` | Belanja toko daring, riwayat & pengaturan akun, pengajuan anggota (tanpa poin/SHU) |
| Anggota | `siti.anggota@unsika.ac.id` | Belanja toko daring + poin belanja & estimasi SHU |
| Kasir POS | `budi.kasir@unsika.ac.id` | Kasir POS gerai & antrean pre-order |
| Admin | `admin@unsika.ac.id` | Akses penuh dashboard, inventaris, anggota, SHU, & POS |

## Alur Deploy

Push ke branch `main` di GitHub akan memicu build dan deploy otomatis ke Vercel (`kopsika-unsika`).
