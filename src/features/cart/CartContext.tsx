"use client";

/**
 * React Context keranjang belanja yang terikat per user ID (`kopsika_cart_v2_<userId>`).
 * Otomatis membersihkan state keranjang saat logout/ganti akun dan menyinkronkan
 * item dengan stok serta harga terbaru dari database.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { createClient } from "@/lib/supabase/client";
import {
  type CartItem,
  LEGACY_CART_KEY,
  type ReconcilableProduct,
  cartKeyForUser,
  clearAllClientCartData,
  reconcileCartItems,
} from "./cartStorage";

export type { CartItem, ReconcilableProduct };

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  hydrated: boolean;
  isAuthenticated: boolean;
  authResolved: boolean;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQty: (productId: string, quantity: number, variantLabel?: string) => void;
  removeItem: (productId: string, variantLabel?: string) => void;
  clearCart: () => void;
  reconcileWithProducts: (latestProducts: ReconcilableProduct[]) => void;
}

const CART_EVENT = "kopsika-cart-updated";
const EMPTY_ITEMS: CartItem[] = [];

let cachedKey: string | null = null;
let cachedRaw: string | null = null;
let cachedParsed: CartItem[] = EMPTY_ITEMS;

function readCartFromStorage(storageKey: string | null): CartItem[] {
  if (typeof window === "undefined" || !storageKey) return EMPTY_ITEMS;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (storageKey === cachedKey && raw === cachedRaw) return cachedParsed;
    cachedKey = storageKey;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_ITEMS;
      return EMPTY_ITEMS;
    }
    const parsed = JSON.parse(raw);
    cachedParsed = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_ITEMS;
    return cachedParsed;
  } catch {
    return EMPTY_ITEMS;
  }
}

function writeCartToStorage(storageKey: string | null, next: CartItem[]) {
  if (typeof window === "undefined" || !storageKey) return;
  try {
    if (next.length === 0) {
      cachedKey = storageKey;
      cachedRaw = null;
      cachedParsed = EMPTY_ITEMS;
      window.localStorage.removeItem(storageKey);
    } else {
      const raw = JSON.stringify(next);
      cachedKey = storageKey;
      cachedRaw = raw;
      cachedParsed = next;
      window.localStorage.setItem(storageKey, raw);
    }
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

function matchesItem(a: CartItem, productId: string, variantLabel?: string) {
  return (
    a.productId === productId &&
    (a.variantLabel ?? "") === (variantLabel ?? "")
  );
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [authResolved, setAuthResolved] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_CART_KEY);
    } catch {
      // Ignore
    }

    const supabase = createClient();
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUserId(data.user?.id ?? null);
      setAuthResolved(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUid = session?.user?.id ?? null;
      if (event === "SIGNED_OUT" || !nextUid) {
        clearAllClientCartData();
        cachedKey = null;
        cachedRaw = null;
        cachedParsed = EMPTY_ITEMS;
      }
      setUserId(nextUid);
      setAuthResolved(true);
      window.dispatchEvent(new Event(CART_EVENT));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const storageKey = userId ? cartKeyForUser(userId) : null;

  const subscribe = useCallback(
    (callback: () => void) => {
      if (typeof window === "undefined") return () => {};
      const onStorage = (e: StorageEvent) => {
        if (!storageKey || e.key === storageKey || e.key === null) callback();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(CART_EVENT, callback);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(CART_EVENT, callback);
      };
    },
    [storageKey]
  );

  const getSnapshot = useCallback(
    () => readCartFromStorage(storageKey),
    [storageKey]
  );

  const items = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => EMPTY_ITEMS
  );
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const addItem = useCallback(
    (incoming: Omit<CartItem, "quantity">, qty = 1) => {
      if (!storageKey) return;
      const safeQty = Math.max(1, qty);
      const prev = readCartFromStorage(storageKey);
      const idx = prev.findIndex((i) =>
        matchesItem(i, incoming.productId, incoming.variantLabel)
      );
      if (idx >= 0) {
        const next = [...prev];
        const existing = next[idx];
        const maxAllowed = incoming.isPreorder
          ? 99
          : Math.max(1, incoming.stock);
        next[idx] = {
          ...existing,
          price: incoming.price,
          stock: incoming.stock,
          quantity: Math.min(maxAllowed, existing.quantity + safeQty),
        };
        writeCartToStorage(storageKey, next);
      } else {
        writeCartToStorage(storageKey, [...prev, { ...incoming, quantity: safeQty }]);
      }
    },
    [storageKey]
  );

  const updateQty = useCallback(
    (productId: string, quantity: number, variantLabel?: string) => {
      if (!storageKey) return;
      const prev = readCartFromStorage(storageKey);
      if (quantity <= 0) {
        writeCartToStorage(
          storageKey,
          prev.filter((i) => !matchesItem(i, productId, variantLabel))
        );
        return;
      }
      writeCartToStorage(
        storageKey,
        prev.map((i) => {
          if (!matchesItem(i, productId, variantLabel)) return i;
          const maxAllowed = i.isPreorder ? 99 : Math.max(1, i.stock);
          return { ...i, quantity: Math.min(maxAllowed, quantity) };
        })
      );
    },
    [storageKey]
  );

  const removeItem = useCallback(
    (productId: string, variantLabel?: string) => {
      if (!storageKey) return;
      const prev = readCartFromStorage(storageKey);
      writeCartToStorage(
        storageKey,
        prev.filter((i) => !matchesItem(i, productId, variantLabel))
      );
    },
    [storageKey]
  );

  const clearCart = useCallback(() => {
    if (!storageKey) return;
    writeCartToStorage(storageKey, []);
  }, [storageKey]);

  const reconcileWithProducts = useCallback(
    (latestProducts: ReconcilableProduct[]) => {
      if (!storageKey) return;
      const prev = readCartFromStorage(storageKey);
      if (prev.length === 0) return;
      const reconciled = reconcileCartItems(prev, latestProducts);
      if (JSON.stringify(prev) !== JSON.stringify(reconciled)) {
        writeCartToStorage(storageKey, reconciled);
      }
    },
    [storageKey]
  );

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    [items]
  );

  const isAuthenticated = Boolean(userId);

  const value = useMemo(
    () => ({
      items,
      totalCount,
      subtotal,
      hydrated,
      isAuthenticated,
      authResolved,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      reconcileWithProducts,
    }),
    [
      items,
      totalCount,
      subtotal,
      hydrated,
      isAuthenticated,
      authResolved,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      reconcileWithProducts,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
