# PRD: Kopsika Platform

Product Requirements Document · Sistem Informasi Koperasi Kampus Berbasis Web

Kopsika Unsika · Program Studi Informatika, Fakultas Ilmu Komputer, Universitas Singaperbangsa Karawang · Versi 1.0 (Draft) · 26 November 2026

## 1. Ringkasan Produk

Kopsika Platform adalah aplikasi web responsif untuk Koperasi Mahasiswa Universitas Singaperbangsa Karawang (Kopsika Unsika). Platform ini menyatukan empat fungsi dalam satu sistem dan satu basis data terpusat:

- Katalog produk online dengan keranjang belanja dan pre-order.
- Pembayaran digital nontunai (QRIS dan e-wallet) melalui payment gateway.
- Point of Sale (POS) dan manajemen inventaris real-time untuk toko fisik.
- Portal anggota untuk melihat riwayat transaksi, poin keanggotaan, dan estimasi Sisa Hasil Usaha (SHU).

Dokumen ini disusun dari Laporan Projek RPL Minggu 1 (System Request, Analisis Kelayakan, Use Case UC-01 sampai UC-19, dan Perancangan Sistem). Bagian yang tidak tercantum di laporan ditandai sebagai **usulan** atau dimasukkan ke Pertanyaan Terbuka (bagian 14).

## 2. Latar Belakang dan Masalah

Operasional Kopsika Unsika saat ini bergantung pada nota kertas dan buku laporan fisik. Masalah utamanya:

| No | Masalah | Dampak |
| --- | --- | --- |
| 1 | Pencatatan dan stok manual | Rentan human error, selisih stok, dan stok tidak termonitor real-time |
| 2 | Layanan terbatas jam toko dan hanya tunai | Mahasiswa yang terbiasa nontunai kesulitan; pemesanan tidak bisa dilakukan di luar jam operasional |
| 3 | Anggota tidak punya akses mandiri | Riwayat transaksi, poin, dan estimasi SHU kurang transparan |
| 4 | Biaya cetak nota dan buku laporan | Beban operasional harian yang sebenarnya bisa dihemat |

## 3. Tujuan dan Metrik Keberhasilan

### 3.1 Tujuan Produk

1. Memodernisasi layanan Kopsika Unsika lewat platform web terintegrasi.
2. Memungkinkan pembelian dan pre-order online dengan pembayaran cashless.
3. Meminimalkan selisih stok dan kesalahan pencatatan lewat POS dan inventaris yang terhubung ke satu basis data.
4. Meningkatkan kepercayaan anggota lewat transparansi transaksi, poin, dan SHU.

### 3.2 Target Bisnis (dari Analisis Kelayakan)

| Indikator | Target |
| --- | --- |
| Peningkatan omzet dari pemesanan online di luar jam toko | Rp25.000.000 pada tahun pertama |
| Pemasukan tambahan dari pre-order merchandise resmi | Rp15.000.000 per tahun |
| Penghematan biaya cetak (nota dan buku laporan) | Rp1.500.000 per tahun |
| NPV 5 tahun (diskonto 10%) | Rp81.828.210 (positif) |
| Payback period | ± 13 bulan |
| Batas aman manfaat (NPV = 0) | ± 48% dari estimasi awal |

Catatan: angka di atas adalah estimasi laporan dan perlu divalidasi bersama pengurus Kopsika.

### 3.3 Metrik Produk (usulan)

| Metrik | Target awal (usulan) |
| --- | --- |
| Selisih stok antara sistem dan stok fisik | Mendekati nol pada stock opname |
| Pesanan online yang berhasil dibayar digital | Seluruh pre-order lewat pembayaran digital (sesuai relasi include UC-05 dan UC-06) |
| Waktu menyelesaikan satu transaksi di POS | Lebih cepat dari pencatatan manual (diukur saat UAT) |
| Anggota yang membuka portal anggota | Dipantau per bulan setelah rilis |

## 4. Pengguna dan Peran

| Aktor | Deskripsi | Use case |
| --- | --- | --- |
| Pelanggan (mahasiswa/dosen) | Pembeli yang berbelanja online | UC-01 sampai UC-07 |
| Anggota Koperasi | Spesialisasi Pelanggan; mewarisi seluruh fungsi Pelanggan | UC-01 sampai UC-07, ditambah UC-08 sampai UC-10 |
| Kasir | Petugas toko fisik | UC-02, UC-11, UC-12, UC-13 |
| Admin / Pengurus Kopsika | Pengelola produk, stok, anggota, SHU, dan laporan | UC-02, UC-14 sampai UC-19 |
| Payment Gateway (QRIS/e-wallet) | Sistem eksternal pemroses pembayaran | UC-06 |

Semua aktor masuk lewat UC-02 Login dengan hak akses berbasis peran (RBAC).

## 5. Ruang Lingkup

### 5.1 Dalam Lingkup

1. Katalog produk online dan pre-order (merchandise, ATK, dan lainnya).
2. Integrasi pembayaran digital QRIS dan e-wallet.
3. Manajemen inventaris dan POS yang terhubung langsung dengan toko fisik.
4. Portal anggota: riwayat transaksi, poin, dan estimasi SHU.
5. Aplikasi web responsif (komputer dan ponsel) dengan basis data relasional terpusat.

### 5.2 Di Luar Lingkup (usulan, perlu disepakati tim)

- Aplikasi mobile native (Android/iOS).
- Pengiriman barang; pengambilan dilakukan di toko Kopsika.
- Marketplace jasa freelance/magang (lihat Pertanyaan Terbuka no. 1).
- Pengelolaan keuangan dan akuntansi koperasi di luar perhitungan SHU.

## 6. Kebutuhan Fungsional

Prioritas memakai MoSCoW: **M** (Must), **S** (Should), **C** (Could).

### 6.1 Akun dan Akses

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-01 | Pengguna dapat registrasi akun | UC-01 | M |
| FR-02 | Pengguna dapat login; menu dan fitur mengikuti peran (RBAC) untuk Pelanggan, Anggota, Kasir, dan Admin | UC-02 | M |
| FR-03 | Kata sandi disimpan dalam bentuk hash | NFR | M |

### 6.2 Katalog, Keranjang, dan Pre-Order

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-04 | Menampilkan katalog produk dengan pencarian dan kategori (ATK, Merchandise, Kebutuhan Kuliah) | UC-03 | M |
| FR-05 | Menampilkan detail produk, harga, status stok, dan label Pre-Order | UC-03 | M |
| FR-06 | Pelanggan dapat menambah, mengubah jumlah, dan menghapus item di keranjang | UC-04 | M |
| FR-07 | Pelanggan dapat membuat pesanan (pre-order) dari keranjang | UC-05 | M |
| FR-08 | Pelanggan dapat melacak status pesanan: Dibayar, Diproses, Siap Diambil, Selesai | UC-07 | M |

### 6.3 Pembayaran Digital

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-09 | Setiap pesanan wajib melalui pembayaran digital (relasi include UC-05 ke UC-06) | UC-06 | M |
| FR-10 | Mendukung QRIS dan e-wallet lewat API payment gateway (mis. Midtrans atau Xendit) | UC-06 | M |
| FR-11 | Status pembayaran diperbarui otomatis dari notifikasi (callback/webhook) payment gateway | UC-06 | M |
| FR-12 | Pembayaran memiliki batas waktu; pesanan yang tidak dibayar dibatalkan dan stok dikembalikan (usulan: 15 menit) | UC-06 | S |

### 6.4 POS dan Inventaris

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-13 | Kasir memproses penjualan di toko fisik: pindai barcode atau cari produk, hitung total, bayar, cetak struk | UC-11 | M |
| FR-14 | Kasir melihat dan memproses pesanan pre-order yang sudah dibayar | UC-12 | M |
| FR-15 | Kasir memantau stok real-time | UC-13 | M |
| FR-16 | Stok berkurang otomatis saat transaksi tersimpan, baik dari POS maupun toko online | UC-11, UC-15 | M |
| FR-17 | Admin mengelola inventaris: stok masuk, penyesuaian stok, dan batas stok minimum | UC-15 | M |
| FR-18 | Notifikasi stok menipis muncul bila stok di bawah batas minimum (relasi extend UC-16 ke UC-15) | UC-16 | S |
| FR-19 | POS menangani gangguan jaringan tanpa kehilangan data transaksi | NFR | S |

### 6.5 Portal Anggota

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-20 | Anggota melihat riwayat transaksi (online dan POS) | UC-08 | M |
| FR-21 | Anggota melihat akumulasi poin keanggotaan | UC-09 | M |
| FR-22 | Anggota melihat estimasi SHU dengan keterangan bahwa nilainya estimasi | UC-10 | M |
| FR-23 | Kasir dapat mengaitkan transaksi POS dengan anggota (usulan: lewat ID anggota) agar poin dan riwayat tercatat | UC-11 | S |

### 6.6 Administrasi dan Laporan

| ID | Kebutuhan | UC | Prioritas |
| --- | --- | --- | --- |
| FR-24 | Admin mengelola data produk dan katalog (tambah, ubah, nonaktifkan) | UC-14 | M |
| FR-25 | Admin mengelola data anggota dan poin | UC-17 | M |
| FR-26 | Admin menghitung dan membagikan SHU | UC-18 | S |
| FR-27 | Admin membuat laporan penjualan dengan filter tanggal dan ekspor | UC-19 | S |

## 7. Alur Pengguna Utama

### 7.1 Pre-Order Online

1. Pelanggan login, membuka katalog, dan memilih produk.
2. Produk ditambahkan ke keranjang, lalu Pelanggan membuka halaman checkout.
3. Pelanggan memilih metode pembayaran (QRIS atau e-wallet).
4. Sistem membuat tagihan di payment gateway dan menampilkan QR dengan hitung mundur.
5. Pelanggan membayar; payment gateway mengirim status ke sistem.
6. Status pesanan menjadi Dibayar, dan pesanan masuk ke daftar pre-order kasir.
7. Kasir memproses pesanan sampai Siap Diambil; Pelanggan mengambil di toko, status menjadi Selesai.

### 7.2 Penjualan di Kasir (POS)

1. Kasir login dan membuka dashboard POS.
2. Kasir memindai barcode atau mencari produk; item masuk ke daftar transaksi.
3. (Opsional) Kasir memasukkan ID anggota.
4. Kasir memilih pembayaran (tunai atau QRIS) dan menyelesaikan transaksi.
5. Stok berkurang otomatis di basis data terpusat; struk dicetak.

### 7.3 Stok Menipis

1. Stok suatu produk turun di bawah batas minimum.
2. Sistem menampilkan notifikasi stok menipis kepada Admin dan Kasir.
3. Admin menambah stok lewat modul inventaris.

## 8. Kebutuhan Non-Fungsional

| ID | Kategori | Kebutuhan |
| --- | --- | --- |
| NFR-01 | Keamanan | Hash kata sandi, HTTPS, RBAC, dan pencadangan data berkala |
| NFR-02 | Integritas data | Transaksi basis data untuk stok dan pembayaran; uji skenario transaksi bersamaan agar stok tidak minus |
| NFR-03 | Kompatibilitas | Responsif di peramban ponsel dan komputer; terhubung dengan pemindai barcode dan printer struk |
| NFR-04 | Kinerja | Antarmuka ringan untuk jaringan kampus yang bisa tidak stabil, dengan penanganan galat jaringan yang jelas |
| NFR-05 | Ketersediaan | Platform dapat diakses di luar jam toko; ada masa transisi paralel (manual dan digital) di awal operasional |
| NFR-06 | Kemudahan penggunaan | Alur belanja dan POS dapat dipakai tanpa pelatihan panjang; pelatihan singkat untuk pengurus dan kasir |
| NFR-07 | Privasi | Data anggota dan transaksi hanya dapat diakses sesuai peran |

## 9. Rancangan Data

Entitas dari laporan: Users, Products, Transactions, Transaction\_Details, Inventory, serta Members dan SHU. Entitas tambahan di bawah adalah **usulan** untuk perancangan ERD.

| Entitas | Isi utama | Sumber |
| --- | --- | --- |
| Users | Akun, peran (Pelanggan, Anggota, Kasir, Admin), hash kata sandi | Laporan |
| Members | Data keanggotaan, ID anggota, total poin | Laporan |
| Products | Nama, kategori, harga, barcode, penanda pre-order, status aktif | Laporan |
| Inventory | Stok saat ini, stok minimum, riwayat stok masuk dan keluar | Laporan |
| Transactions | Transaksi online dan POS, pembeli, kasir, total, status, waktu | Laporan |
| Transaction\_Details | Item per transaksi: produk, jumlah, harga satuan | Laporan |
| SHU | Periode, perhitungan, dan pembagian SHU per anggota | Laporan |
| Payments | Metode, referensi payment gateway, status pembayaran | Usulan |
| Point\_Ledger | Catatan poin masuk dan keluar per transaksi | Usulan |
| Categories | Kategori produk | Usulan |

Relasi utama: satu User dapat memiliki satu Member; satu Transaction memiliki banyak Transaction\_Details; satu Transaction memiliki satu atau lebih Payments; satu Product memiliki satu Inventory.

## 10. Integrasi dan Teknologi

Laporan menyatakan pilihan teknologi akhir ditentukan tim. Rekomendasi dari laporan:

| Komponen | Arah dari laporan |
| --- | --- |
| Aplikasi | Web responsif, arsitektur klien-server |
| Basis data | Relasional terpusat (mis. MySQL atau PostgreSQL) |
| Pembayaran | API payment gateway (mis. Midtrans atau Xendit); mode sandbox selama pengembangan |
| Perangkat kasir | Pemindai barcode dan printer struk |
| Hosting | Server cloud dan domain (± Rp300.000 per bulan) |

Dokumen UML pendukung: use case diagram (sudah ada), activity diagram, class diagram, sequence diagram, dan ERD.

## 11. Rancangan Antarmuka

Wireframe dan mockup dibuat dengan Google Stitch. Layar yang direncanakan:

| No | Layar | Platform utama |
| --- | --- | --- |
| 1 | Login dan Registrasi | Mobile |
| 2 | Beranda dan Katalog | Mobile |
| 3 | Detail Produk | Mobile |
| 4 | Keranjang dan Checkout | Mobile |
| 5 | Pembayaran QRIS | Mobile |
| 6 | Status Pesanan | Mobile |
| 7 | Portal Anggota | Mobile |
| 8 | Dashboard Kasir (POS) | Desktop |
| 9 | Manajemen Inventaris | Desktop |
| 10 | Dashboard Admin | Desktop |
| 11 | Kelola SHU dan Laporan | Desktop |

Arah visual: nuansa emas/kuning khas UNSIKA, teks gelap, aksen hijau untuk status sukses, serta merah atau oranye untuk peringatan stok. Seluruh teks antarmuka berbahasa Indonesia.

## 12. Pengujian dan Kriteria Penerimaan

Metode: black-box testing, pengujian integrasi antarmodul, dan User Acceptance Testing (UAT) bersama pengurus dan kasir Kopsika.

| Fitur | Kriteria penerimaan |
| --- | --- |
| Login dan RBAC | Setiap peran hanya melihat menu sesuai haknya; akses ke halaman peran lain ditolak |
| Keranjang dan checkout | Total harga sesuai jumlah dan harga produk; item bisa diubah dan dihapus |
| Pembayaran | Status pesanan berubah ke Dibayar otomatis setelah pembayaran sandbox berhasil; pesanan kedaluwarsa dibatalkan |
| POS | Transaksi tersimpan, stok berkurang otomatis, struk tercetak |
| Stok real-time | Penjualan di POS langsung terlihat di toko online, dan sebaliknya |
| Stok bersamaan | Dua transaksi bersamaan pada stok terakhir tidak membuat stok minus |
| Notifikasi stok | Muncul tepat saat stok melewati batas minimum |
| Portal anggota | Riwayat, poin, dan estimasi SHU sesuai data transaksi anggota |
| Responsif | Layar pelanggan tampil baik di ukuran ponsel; layar kasir dan admin di desktop |

## 13. Rencana Rilis

Pengembangan memakai model Waterfall, dikerjakan tim 5 orang dalam satu semester (estimasi pengembangan 2 bulan).

| Tahap | Keluaran |
| --- | --- |
| 1. Analisis kebutuhan | System Request, analisis kelayakan, wawancara pengurus Kopsika, use case diagram |
| 2. Perancangan sistem | Activity, class, dan sequence diagram, ERD, wireframe/mockup |
| 3. Implementasi | Kode aplikasi web, integrasi payment gateway (sandbox), modul POS dan inventaris |
| 4. Pengujian | Black-box testing, pengujian integrasi, UAT |
| 5. Peluncuran | Pelatihan pengurus dan kasir, masa transisi paralel manual dan digital |

Usulan pembagian rilis: **Rilis 1** berisi akun, katalog, keranjang, pembayaran, POS, dan inventaris (semua Must). **Rilis 2** berisi laporan, SHU lanjutan, dan notifikasi (Should).

## 14. Asumsi, Risiko, dan Pertanyaan Terbuka

### 14.1 Asumsi

- Kopsika Unsika dapat mendaftar sebagai merchant payment gateway.
- Belum ada sistem digital lama yang harus diintegrasikan.
- Manfaat bisnis tetap setiap tahun tanpa pertumbuhan (asumsi analisis kelayakan).
- Jaringan internet kampus tersedia di area toko.

### 14.2 Risiko

| Risiko | Tingkat | Mitigasi |
| --- | --- | --- |
| Persyaratan merchant payment gateway (QRIS/e-wallet) | Sedang | Gunakan sandbox; pastikan pendaftaran merchant sebelum implementasi |
| Sinkronisasi stok antara POS dan toko online | Sedang | Satu basis data terpusat; stok berkurang otomatis; uji transaksi bersamaan |
| Keamanan data transaksi dan anggota | Sedang | Hash kata sandi, RBAC, HTTPS, pencadangan berkala |
| Koneksi tidak stabil di kampus | Rendah | Antarmuka ringan; penanganan galat jaringan di POS |
| Kebiasaan pencatatan manual dan transaksi tunai | Sedang | Pelatihan, panduan, dan masa transisi paralel |
| Pemahaman proses internal (stok, poin, SHU) belum penuh | Sedang | Wawancara pengurus Kopsika pada tahap analisis |

### 14.3 Pertanyaan Terbuka

1. **Business Need di System Request** (hlm. 6 laporan) membahas platform penghubung mahasiswa dengan klien freelance/magang, sementara seluruh bagian lain membahas koperasi kampus. Perlu diseragamkan; PRD ini mengikuti versi koperasi kampus.
2. Rumus perolehan **poin keanggotaan** (misalnya poin per sekian rupiah) dan kegunaannya belum ditentukan.
3. Rumus **SHU** per anggota belum ditentukan. Laporan menyebut pembagian menurut jasa usaha sesuai anggaran dasar koperasi; perlu konfirmasi pengurus.
4. Cara kerja **pre-order**: apakah memakai kuota, batas waktu pemesanan, atau stok biasa; dan kapan stok dikurangi atau dicadangkan.
5. **Pembayaran tunai** di POS dicatat di sistem atau hanya QRIS; dan apakah pembayaran online mendukung metode selain QRIS dan e-wallet.
6. Cara **menjadi anggota**: apakah pendaftaran anggota dilakukan online atau lewat pengurus, dan apakah ada iuran.
7. Pilihan akhir **stack teknologi** (bahasa, framework, basis data) dan payment gateway.
8. Kebijakan **pembatalan dan pengembalian dana** untuk pesanan yang sudah dibayar.
9. Tipe perangkat POS dan printer struk yang akan dipakai, karena memengaruhi cara integrasi.
