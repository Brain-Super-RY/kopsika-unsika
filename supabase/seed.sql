# ==============================================================================
# Kopsika UNSIKA Platform — Data Seed Idempotent
# ==============================================================================
# Catatan Akun Demo (dikelola melalui Supabase Auth / Dashboard, sandi: Kopsika2026!):
#   - Pelanggan : rina.pelanggan@unsika.ac.id (role: pelanggan, PLG-UNSIKA-0901)
#   - Anggota   : siti.anggota@unsika.ac.id   (role: anggota,   ANG-UNSIKA-0412)
#   - Kasir POS : budi.kasir@unsika.ac.id     (role: kasir,     KAS-UNSIKA-0008)
#   - Admin     : admin@unsika.ac.id          (role: admin,     ADM-UNSIKA-0001)
# ==============================================================================

INSERT INTO public.products (
  sku,
  name,
  slug,
  category,
  description,
  price,
  stock,
  min_stock,
  is_preorder,
  preorder_estimate,
  image_url,
  is_active
)
VALUES
  (
    'SKU-ATK-001',
    'Buku Tulis A5 & Pena Gel',
    'buku-tulis-a5-pena-gel',
    'ATK',
    'Paket bundling 2 buku tulis kampus ukuran A5 (70 gsm, isi 58 lembar) plus 2 pena gel hitam 0.5mm nyaman untuk mencatat kuliah.',
    25000,
    47,
    20,
    false,
    NULL,
    '/images/buku-tulis.jpg',
    true
  ),
  (
    'SKU-ATK-019',
    'Kertas HVS A4 80gr (Rim)',
    'kertas-hvs-a4-80gr',
    'ATK',
    '1 rim kertas HVS putih ukuran A4 80 gsm (500 lembar), cocok untuk cetak skripsi, laporan praktikum, dan makalah.',
    52000,
    10,
    10,
    false,
    NULL,
    '/images/kertas-hvs.jpg',
    true
  ),
  (
    'SKU-KUL-007',
    'Lanyard & Holder KTM',
    'lanyard-holder-ktm',
    'Kebutuhan Kuliah',
    'Tali lanyard bahan tisu lembut dengan cetak logo UNSIKA dua sisi serta card holder transparan untuk Kartu Tanda Mahasiswa.',
    18000,
    4,
    15,
    false,
    NULL,
    '/images/lanyard-ktm.jpg',
    true
  ),
  (
    'SKU-KUL-012',
    'Map Batik UNSIKA',
    'map-batik-unsika',
    'Kebutuhan Kuliah',
    'Map sampul motif batik resmi UNSIKA berbahan tebal untuk berkas KRS, bimbingan skripsi, dan administrasi akademik.',
    12000,
    5,
    10,
    false,
    NULL,
    '/images/map-batik.jpg',
    true
  ),
  (
    'SKU-MRC-001',
    'Jaket Almamater UNSIKA',
    'jaket-almamater-unsika',
    'Merchandise',
    'Jas almamater resmi Universitas Singaperbangsa Karawang berbahan American Drill premium yang adem, rapi, dan dilengkapi bordir emblem UNSIKA presisi di dada kiri.',
    165000,
    34,
    15,
    true,
    'Estimasi 7 hari kerja',
    '/images/jaket-almamater.jpg',
    true
  ),
  (
    'SKU-MRC-009',
    'Totebag Kanvas UNSIKA',
    'totebag-kanvas-unsika',
    'Merchandise',
    'Totebag kanvas tebal 12oz dengan sablon emblem Kopsika & UNSIKA, muat laptop 14 inci serta buku modul kuliah.',
    45000,
    22,
    10,
    true,
    'Batch November • Estimasi 5 hari',
    '/images/totebag-kanvas.png',
    true
  ),
  (
    'SKU-MRC-014',
    'Tumbler Kopsika 500ml',
    'tumbler-kopsika-500ml',
    'Merchandise',
    'Botol minum stainless steel double-wall 500ml edisi Kopsika UNSIKA, tahan panas dan dingin hingga 8 jam.',
    40000,
    26,
    10,
    false,
    NULL,
    '/images/tumbler-kopsika.png',
    true
  )
ON CONFLICT (sku) DO NOTHING;

INSERT INTO public.shu_periods (fiscal_year, total_pool, notes)
VALUES
  (2023, 28000000, 'Tahun buku 2023'),
  (2024, 34000000, 'Tahun buku 2024'),
  (2025, 39500000, 'Tahun buku 2025'),
  (2026, 42500000, 'Estimasi tahun buku berjalan 2026')
ON CONFLICT (fiscal_year) DO NOTHING;
