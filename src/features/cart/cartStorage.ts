/**
 * Helper penyimpanan keranjang di `localStorage` dan fungsi rekonsiliasi item
 * terhadap data produk terbaru dari Supabase (hapus produk nonaktif/habis,
 * perbarui harga, dan clamp qty ke stok tersedia).
 */
export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  price: number;
  imageUrl: string | null;
  isPreorder: boolean;
  stock: number;
  variantLabel?: string;
  quantity: number;
}

export interface ReconcilableProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  image_url: string | null;
  is_preorder: boolean;
  stock: number;
  is_active: boolean;
}

export const LEGACY_CART_KEY = "kopsika_cart_v1";
export const CART_KEY_PREFIX = "kopsika_cart_v2_";
const POS_DRAFT_KEY = "kopsika_pos_draft_v1";

export function cartKeyForUser(userId: string): string {
  return `${CART_KEY_PREFIX}${userId}`;
}

/** Removes all anonymous, per-user cart, and draft keys from browser storage. */
export function clearAllClientCartData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_CART_KEY);
    window.localStorage.removeItem(POS_DRAFT_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CART_KEY_PREFIX)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Reconciles cached cart items against live product records from Supabase:
 * drops inactive, deleted, or zero-stock non-preorder items; refreshes prices;
 * and clamps quantities to live stock limits.
 */
export function reconcileCartItems(
  items: CartItem[],
  latestProducts: ReconcilableProduct[]
): CartItem[] {
  const byId = new Map<string, ReconcilableProduct>();
  for (const p of latestProducts) {
    byId.set(p.id, p);
  }

  const next: CartItem[] = [];
  for (const item of items) {
    const live = byId.get(item.productId);
    if (!live || !live.is_active) continue;
    if (!live.is_preorder && live.stock <= 0) continue;

    const maxAllowed = live.is_preorder ? 99 : Math.max(1, live.stock);
    const clampedQty = Math.min(maxAllowed, Math.max(1, item.quantity));

    next.push({
      ...item,
      sku: live.sku,
      name: live.name,
      price: live.price,
      imageUrl: live.image_url,
      isPreorder: live.is_preorder,
      stock: live.stock,
      quantity: clampedQty,
    });
  }

  return next;
}
