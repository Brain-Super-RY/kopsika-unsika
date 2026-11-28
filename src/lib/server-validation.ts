const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  return /CONFLICT_STALE_STOCK|tidak mencukupi|sudah dibatalkan|telah habis|dikembalikan ke tahap sebelumnya|duplicate key/i.test(
    message
  );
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
