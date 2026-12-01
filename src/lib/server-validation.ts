/**
 * Validator payload sisi server & pemformat pesan galat checkout.
 * Semua route API memakai modul ini agar batas input (UUID, qty 1-99,
 * nama/NIM/HP, dan pesan stok bentrok) konsisten sebelum menyentuh DB.
 */
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Memeriksa apakah nilai berupa UUID v1-v5 yang valid. */
export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export interface ValidatedOrderItem {
  product_id: string;
  quantity: number;
  variant_label: string | null;
}

export function validateOrderItems(
  rawItems: unknown
): { ok: true; items: ValidatedOrderItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: "Daftar produk tidak boleh kosong." };
  }
  if (rawItems.length > 50) {
    return { ok: false, error: "Maksimal 50 baris produk per transaksi." };
  }

  const normalized: ValidatedOrderItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: "Format item pesanan tidak valid." };
    }
    const row = entry as Record<string, unknown>;
    if (!isValidUuid(row.product_id)) {
      return { ok: false, error: "ID produk tidak valid." };
    }
    const qty = row.quantity;
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, error: "Jumlah produk harus bilangan bulat 1–99." };
    }
    let variant: string | null = null;
    if (row.variant_label !== undefined && row.variant_label !== null) {
      if (typeof row.variant_label !== "string") {
        return { ok: false, error: "Label varian tidak valid." };
      }
      const trimmed = row.variant_label.trim();
      if (trimmed.length > 80) {
        return { ok: false, error: "Label varian maksimal 80 karakter." };
      }
      variant = trimmed || null;
    }

    normalized.push({
      product_id: row.product_id.trim(),
      quantity: qty,
      variant_label: variant,
    });
  }

  return { ok: true, items: normalized };
}

export function isConflictMessage(message: string): boolean {
  return /CONFLICT_STALE_STOCK|tidak mencukupi|sudah dibatalkan|telah habis|tinggal \d+ unit|tidak tersedia di katalog|banyak pesanan|dikembalikan ke tahap sebelumnya|duplicate key|menunggu pembayaran|menunggu verifikasi|sudah diproses|sudah memiliki status|deadlock|could not serialize|lock timeout/i.test(
    message
  );
}

/** Formats raw Postgres/RPC checkout errors into polite, clear Indonesian copy for buyers. */
export function formatPoliteCheckoutError(rawMessage: string): string {
  const clean = rawMessage.trim();
  const stockMatch = clean.match(
    /^Stok (.+) tidak mencukupi \(tersisa (\d+)\)\.?$/i
  );
  if (stockMatch) {
    const productName = stockMatch[1].trim();
    const remaining = Number(stockMatch[2]);
    if (remaining <= 0) {
      return `Mohon maaf, stok ${productName} saat ini telah habis karena baru saja dipesan oleh pembeli lain. Silakan hapus produk ini dari keranjang atau pilih produk lain di katalog.`;
    }
    return `Mohon maaf, stok ${productName} yang tersedia saat ini tinggal ${remaining} unit. Silakan sesuaikan jumlah pesanan di keranjang Anda terlebih dahulu.`;
  }

  if (/tidak ditemukan atau (?:sudah )?tidak aktif/i.test(clean)) {
    return "Mohon maaf, salah satu produk di keranjang Anda saat ini sudah tidak tersedia di katalog. Silakan perbarui isi keranjang Anda.";
  }

  if (/deadlock|could not serialize|lock timeout|CONFLICT_STALE_STOCK/i.test(clean)) {
    return "Mohon maaf, sistem sedang memproses banyak pesanan secara bersamaan. Silakan coba tekan Bayar Sekarang beberapa saat lagi.";
  }

  return (
    clean ||
    "Mohon maaf, pesanan belum dapat diproses saat ini. Silakan periksa kembali keranjang Anda."
  );
}

export interface ValidatedProfileUpdate {
  full_name: string;
  nim: string | null;
  phone: string | null;
}

export function validateProfileUpdate(
  raw: unknown
): { ok: true; data: ValidatedProfileUpdate } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Payload profil tidak valid." };
  }
  const obj = raw as Record<string, unknown>;
  const fullName =
    typeof obj.full_name === "string" ? obj.full_name.trim() : "";
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, error: "Nama lengkap wajib diisi (2–100 karakter)." };
  }

  let nim: string | null = null;
  if (obj.nim !== undefined && obj.nim !== null) {
    if (typeof obj.nim !== "string") {
      return { ok: false, error: "Format NIM / NIDN tidak valid." };
    }
    const trimmed = obj.nim.trim();
    if (trimmed.length > 30) {
      return { ok: false, error: "NIM / NIDN maksimal 30 karakter." };
    }
    if (trimmed && !/^[A-Za-z0-9.\-\s]+$/.test(trimmed)) {
      return {
        ok: false,
        error: "NIM / NIDN hanya boleh berisi huruf, angka, titik, atau tanda hubung.",
      };
    }
    nim = trimmed || null;
  }

  let phone: string | null = null;
  if (obj.phone !== undefined && obj.phone !== null) {
    if (typeof obj.phone !== "string") {
      return { ok: false, error: "Format nomor HP tidak valid." };
    }
    const trimmed = obj.phone.trim();
    if (trimmed.length > 25) {
      return { ok: false, error: "Nomor HP maksimal 25 karakter." };
    }
    if (trimmed && !/^[0-9+\-\s()]+$/.test(trimmed)) {
      return {
        ok: false,
        error: "Nomor HP hanya boleh berisi angka, spasi, atau simbol + - ( ).",
      };
    }
    phone = trimmed || null;
  }

  return { ok: true, data: { full_name: fullName, nim, phone } };
}

export interface ValidatedMembershipRequestInput {
  nim: string;
  phone: string | null;
  faculty: string | null;
  note: string | null;
}

export function validateMembershipRequestInput(
  raw: unknown
):
  | { ok: true; data: ValidatedMembershipRequestInput }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Payload pengajuan tidak valid." };
  }
  const obj = raw as Record<string, unknown>;
  const nim = typeof obj.nim === "string" ? obj.nim.trim() : "";
  if (nim.length < 5 || nim.length > 30) {
    return { ok: false, error: "NIM / NIDN wajib diisi (5–30 karakter)." };
  }
  if (!/^[A-Za-z0-9.\-\s]+$/.test(nim)) {
    return {
      ok: false,
      error: "NIM / NIDN hanya boleh berisi huruf, angka, titik, atau tanda hubung.",
    };
  }

  let phone: string | null = null;
  if (obj.phone !== undefined && obj.phone !== null) {
    if (typeof obj.phone !== "string") {
      return { ok: false, error: "Format nomor HP tidak valid." };
    }
    const trimmed = obj.phone.trim();
    if (trimmed.length > 25) {
      return { ok: false, error: "Nomor HP maksimal 25 karakter." };
    }
    if (trimmed && !/^[0-9+\-\s()]+$/.test(trimmed)) {
      return { ok: false, error: "Nomor HP tidak valid." };
    }
    phone = trimmed || null;
  }

  let faculty: string | null = null;
  if (obj.faculty !== undefined && obj.faculty !== null) {
    if (typeof obj.faculty !== "string") {
      return { ok: false, error: "Format fakultas tidak valid." };
    }
    const trimmed = obj.faculty.trim();
    if (trimmed.length > 100) {
      return { ok: false, error: "Fakultas / Prodi maksimal 100 karakter." };
    }
    faculty = trimmed || null;
  }

  let note: string | null = null;
  if (obj.note !== undefined && obj.note !== null) {
    if (typeof obj.note !== "string") {
      return { ok: false, error: "Format catatan tidak valid." };
    }
    const trimmed = obj.note.trim();
    if (trimmed.length > 300) {
      return { ok: false, error: "Catatan pengajuan maksimal 300 karakter." };
    }
    note = trimmed || null;
  }

  return { ok: true, data: { nim, phone, faculty, note } };
}

export function detectImageMime(
  bytes: Uint8Array
): { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" } | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}
