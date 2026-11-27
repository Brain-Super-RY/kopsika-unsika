# Kopsika UNSIKA Platform

Platform digital resmi Koperasi Mahasiswa Universitas Singaperbangsa Karawang (Kopsika UNSIKA) — mencakup Toko Daring & Pre-Order Mahasiswa, Portal Anggota (Poin & Estimasi SHU), Kasir POS Desktop, Manajemen Inventaris, serta Laporan & Distribusi SHU Pengurus.

- **URL Produksi:** https://kopsika-unsika.vercel.app
- **Deploy Region:** Vercel Singapore (`sin1`) + Supabase Singapore (`ap-southeast-1`)

## Teknologi Utama

- **Next.js 16 (App Router + TypeScript)** dengan Route Groups dan `src/proxy.ts` (konvensi middleware resmi Next.js 16)
- **React 19**
- **Tailwind CSS v4** dengan token desain *Warm Gold* melalui `@theme` di [src/app/globals.css](src/app/globals.css) (tanpa `tailwind.config.ts`)
- **Supabase** (Auth, PostgreSQL 17, Row-Level Security, `SECURITY DEFINER` RPCs)

## Struktur Folder

```text
kopsika-platform/
├── docs/                       # PRD & laporan pengujian
├── supabase/
│   ├── migrations/             # Skema SQL tabel, RLS, & fungsi RPC
│   └── seed.sql                # Data seed produk & tahun buku SHU
├── public/images/              # Aset gambar produk & banner
├── src/
│   ├── app/                    # Next.js App Router (hanya routing, layout, & API)
│   │   ├── (auth)/login/       # Halaman masuk & daftar
│   │   ├── (shop)/             # Toko daring (/, /katalog, /produk/[id], /keranjang, /pembayaran/[id], /pesanan)
│   │   ├── (member)/akun/      # Portal anggota (/akun)
│   │   ├── (pos)/kasir/        # Dashboard kasir POS (/kasir)
│   │   ├── (admin)/admin/      # Panel admin (/admin, /admin/inventaris, /admin/anggota, /admin/shu)
│   │   └── api/                # Route Handlers (callback pembayaran & ekspor CSV)
│   ├── features/               # Modul domain per fitur (auth, catalog, cart, orders, payments, pos, inventory, members, shu, admin)
│   ├── components/
│   │   ├── ui/                 # Komponen UI kecil reusable (KopsikaLogo, StatusBadge, QrCodeSvg)
│   │   └── layout/             # Shell navigasi (MobileShell, KasirShell, AdminShell)
│   ├── lib/                    # Konfigurasi Supabase, constants, utils, barrel kopsika.ts
│   ├── types/                  # database.types.ts (generated dari Supabase)
│   └── proxy.ts                # Proteksi sesi & RBAC per route (Next.js 16)
├── tests/                      # Pengujian integrasi
├── .env.example
└── vercel.json                 # Pin region ke sin1
```

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env.local   # Isi NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

### Skrip Pengujian & Build

- `npm test` — Unit test logika bisnis Kopsika (Rupiah, poin, proporsi SHU, status stok, CSV)
- `npx tsc --noEmit` — Pemeriksaan tipe TypeScript
- `npm run lint` — Pemeriksaan ESLint
- `npm run build` — Build produksi Next.js

## Akun Demo (Sandi: `Kopsika2026!`)

| Peran | Email | Keterangan |
| --- | --- | --- |
| Pelanggan | `rina.pelanggan@unsika.ac.id` | Belanja toko daring (non-anggota, tanpa poin/SHU) |
| Anggota | `siti.anggota@unsika.ac.id` | Belanja toko daring + poin belanja & estimasi SHU |
| Kasir POS | `budi.kasir@unsika.ac.id` | Kasir POS gerai & antrean pre-order |
| Admin | `admin@unsika.ac.id` | Akses penuh dashboard, inventaris, anggota, SHU, & POS |

## Alur Deploy

Push ke branch `main` di GitHub akan memicu deploy otomatis ke Vercel (`kopsika-unsika`).
