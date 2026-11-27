"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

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

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  hydrated: boolean;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQty: (productId: string, quantity: number, variantLabel?: string) => void;
  removeItem: (productId: string, variantLabel?: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "kopsika_cart_v1";
const CART_EVENT = "kopsika-cart-updated";
const EMPTY_ITEMS: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedParsed: CartItem[] = EMPTY_ITEMS;

function readCartFromStorage(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_ITEMS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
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

function writeCartToStorage(next: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(next);
    cachedRaw = raw;
    cachedParsed = next;
    window.localStorage.setItem(STORAGE_KEY, raw);
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

function subscribeCart(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CART_EVENT, callback);
  };
}

const CartContext = createContext<CartContextValue | null>(null);

function matchesItem(a: CartItem, productId: string, variantLabel?: string) {
  return (
    a.productId === productId &&
    (a.variantLabel ?? "") === (variantLabel ?? "")
  );
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(
    subscribeCart,
    readCartFromStorage,
    () => EMPTY_ITEMS
  );
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const addItem = useCallback(
    (incoming: Omit<CartItem, "quantity">, qty = 1) => {
      const safeQty = Math.max(1, qty);
      const prev = readCartFromStorage();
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
        writeCartToStorage(next);
      } else {
        writeCartToStorage([...prev, { ...incoming, quantity: safeQty }]);
      }
    },
    []
  );

  const updateQty = useCallback(
    (productId: string, quantity: number, variantLabel?: string) => {
      const prev = readCartFromStorage();
      if (quantity <= 0) {
        writeCartToStorage(
          prev.filter((i) => !matchesItem(i, productId, variantLabel))
        );
        return;
      }
      writeCartToStorage(
        prev.map((i) => {
          if (!matchesItem(i, productId, variantLabel)) return i;
          const maxAllowed = i.isPreorder ? 99 : Math.max(1, i.stock);
          return { ...i, quantity: Math.min(maxAllowed, quantity) };
        })
      );
    },
    []
  );

  const removeItem = useCallback(
    (productId: string, variantLabel?: string) => {
      const prev = readCartFromStorage();
      writeCartToStorage(
        prev.filter((i) => !matchesItem(i, productId, variantLabel))
      );
    },
    []
  );

  const clearCart = useCallback(() => {
    writeCartToStorage([]);
  }, []);

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      totalCount,
      subtotal,
      hydrated,
      addItem,
      updateQty,
      removeItem,
      clearCart,
    }),
    [items, totalCount, subtotal, hydrated, addItem, updateQty, removeItem, clearCart]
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
