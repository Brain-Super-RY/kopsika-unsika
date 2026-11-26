# Laporan Pengujian Aplikasi — Kopsika Platform (UNSIKA)

Tanggal Pengujian: 26 November 2026  
Cakupan: Unit Test Logika Bisnis, Integrasi E2E (Next.js + Supabase), RBAC 4 Peran, dan Uji Konkurensi Stok (Bagian 12 PRD)

---

## 1. Ringkasan Eksekusi Otomatis

| Suite Pengujian | Perintah | Jumlah Kasus | Lulus | Gagal | Status |
|---|---|---|---|---|---|
| Unit Test Logika Bisnis | `npm test` | 6 | 6 | 0 | **LULUS** |
| Audit Kepatuhan Warna Desain | PowerShell grep `src/` | 1 | 1 | 0 | **LULUS (0 biru)** |
| TypeScript Static Check | `npx tsc --noEmit` | - | - | - | **LULUS (0 error)** |
| ESLint & Next.js Rules | `npm run lint` | - | - | - | **LULUS (0 error/warning)** |
| Production Build | `npm run build` | - | - | - | **LULUS** |
| Integrasi E2E & Konkurensi | `npm run test:integration` | 4 | 4 | 0 | **LULUS** |

---

## 2. Matriks Pengujian Fungsional & Integrasi (Sesuai Bagian 12 PRD)

| ID | Fitur / Skenario PRD | Metode Uji | Hasil Observasi Aktual | Status |
|---|---|---|---|---|
| T-01 | **Login & RBAC 4 Peran** (`pelanggan`, `anggota`, `kasir`, `admin`) | Request HTTP tanpa cookie ke `/kasir` & `/api/admin/reports/export`, serta request ber-cookie untuk keempat peran | Anonim ke `/kasir` diarahkan ke `/login`; anonim ke `/api/admin/reports/export` mengembalikan `401`; `pelanggan`, `anggota`, dan `kasir` mendapat `403`; hanya `admin` mendapat `200` CSV UTF-8 BOM | **LULUS** |
| T-02 | **Checkout Online & Callback Pembayaran (FR-07, FR-11)** | `create_online_order` oleh `pelanggan` & `anggota` dilanjutkan `POST /api/payments/callback` (`status: paid`) | Kedua pesanan berubah ke status `dibayar`, stok berkurang dari `5 → 4 → 3`, dan tabel `payments` terupdate `paid` | **LULUS** |
| T-03 | **Poin Keanggotaan Eksklusif Anggota (UC-09, Bagian 4 PRD)** | Bandingkan poin hasil transaksi Rp25.000 antara `pelanggan` (`PLG-UNSIKA-0901`) dan `anggota` (`ANG-UNSIKA-0412`) | `pelanggan` menerima `0` poin; `anggota` menerima `+2` poin (`floor(25000 / 10000)`) | **LULUS** |
| T-04 | **Sinkronisasi Stok Real-Time POS (FR-13, FR-16)** | `create_pos_order` oleh `kasir` untuk `1` unit produk dengan lookup `ANG-UNSIKA-0412` | Stok langsung berkurang dari `3 → 2`, poin anggota bertambah `+2`, dan `inventory_logs` mencatat `sale_pos` | **LULUS** |
| T-05 | **Konkurensi Stok Terakhir (NFR-02)** | Set stok produk menjadi `1`, lalu kirim 2 permintaan `create_online_order` secara bersamaan (`Promise.all`) dari `anggota` dan `pelanggan` | Tepat **1 transaksi berhasil** dan **1 transaksi ditolak** oleh database lock (`FOR UPDATE`); stok akhir berhenti di `0` (tidak minus) | **LULUS** |
| T-06 | **Pembatalan & Pengembalian Stok (FR-12)** | `advance_order_status(..., 'dibatalkan')` pada pesanan pemenang uji konkurensi | Status berubah ke `dibatalkan`, stok otomatis kembali menjadi `1`, dan `inventory_logs` mencatat `cancel_restore` | **LULUS** |
| T-07 | **Perhitungan Format Rupiah, Poin, SHU & Ekspor CSV** | Unit test di `src/lib/__tests__/kopsika.test.ts` | Pembagian SHU proporsional menutup selisih pembulatan tepat ke `totalPool`, kasus transaksi nol aman dari *division by zero*, dan CSV melakukan *escaping* kutip/koma dengan benar | **LULUS** |

---

## 3. Catatan Keamanan & Kebersihan Lingkungan Uji
- Seluruh pengujian integrasi menggunakan 4 akun terkonfirmasi yang sudah ada (`rina.pelanggan@unsika.ac.id`, `siti.anggota@unsika.ac.id`, `budi.kasir@unsika.ac.id`, `admin@unsika.ac.id`) tanpa memanggil `auth.signUp`, sehingga **0 email transaksional** dikirim selama pengujian.
- Produk uji sementara (`SKU-TEST-*`) dan status pesanan uji dibersihkan otomatis pada blok `after()` sehingga data demo tetap bersih.
