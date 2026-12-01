"use client";

/**
 * Kartu item individual di halaman keranjang untuk mengatur kuantitas (+/-), melihat label pre-order/stok, atau menghapus item.
 */
import React from "react";
import { formatRupiah } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CartItem } from "./CartContext";

export function CartItemCard({
  item,
  onUpdateQty,
  onRemove,
}: {
  item: CartItem;
  onUpdateQty: (productId: string, quantity: number, variantLabel?: string) => void;
  onRemove: (productId: string, variantLabel?: string) => void;
}) {
  return (
    <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex gap-gutter-md">
      <img
        src={item.imageUrl || "/images/hero-banner.jpg"}
        alt={item.name}
        className="w-20 h-20 rounded-lg object-cover bg-light-surface-container-low border border-light-outline-variant shrink-0"
      />
      <div className="flex-1 flex flex-col justify-between min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-title text-title-sm text-light-on-surface truncate">
              {item.name}
            </h3>
            <div className="flex items-center gap-gutter-xs mt-1 flex-wrap">
              <StatusBadge
                label={item.isPreorder ? "Pre-Order" : "Stok Tersedia"}
                tone={item.isPreorder ? "warning" : "success"}
              />
              {item.variantLabel ? (
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {item.variantLabel}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            aria-label={`Hapus ${item.name}`}
            onClick={() => onRemove(item.productId, item.variantLabel)}
            className="text-light-on-surface-variant hover:text-light-error"
          >
            <span className="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>

        <div className="flex items-center justify-between mt-gutter-sm">
          <span className="font-title text-title-sm text-light-primary tabular-nums">
            {formatRupiah(item.price)}
          </span>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              aria-label="Kurangi"
              onClick={() =>
                onUpdateQty(item.productId, item.quantity - 1, item.variantLabel)
              }
              className="w-7 h-7 rounded-lg border border-light-outline-variant flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]">
                remove
              </span>
            </button>
            <span className="font-mono text-mono-md w-5 text-center tabular-nums">
              {item.quantity}
            </span>
            <button
              type="button"
              aria-label="Tambah"
              onClick={() =>
                onUpdateQty(item.productId, item.quantity + 1, item.variantLabel)
              }
              className="w-7 h-7 rounded-lg border border-light-outline-variant flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
