"use client";

/**
 * Panel pencarian cepat produk berdasarkan nama atau SKU (termasuk dukungan pemindai barcode) untuk Kasir POS.
 */
import React from "react";
import type { Product } from "@/lib/constants";
import { formatRupiah } from "@/lib/utils";

export function PosProductPicker({
  searchQuery,
  matches,
  searchInputRef,
  onSearchChange,
  onBarcodeEnter,
  onAddProduct,
}: {
  searchQuery: string;
  matches: Product[];
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (q: string) => void;
  onBarcodeEnter: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onAddProduct: (p: Product) => void;
}) {
  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-col sm:flex-row gap-gutter-sm">
        <div className="relative flex-1">
          <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
            qr_code_scanner
          </span>
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onBarcodeEnter}
            placeholder="Pindai barcode / ketik SKU lalu Enter (F2)..."
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
        {matches.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={!p.is_preorder && p.stock <= 0}
            onClick={() => onAddProduct(p)}
            className="rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-secondary-container/60 disabled:opacity-50 p-gutter-sm text-left transition-colors duration-120 flex flex-col justify-between gap-1"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[11px] text-light-on-surface-variant">
                {p.sku}
              </span>
              <span className="font-label text-[11px] text-light-on-surface-variant tabular-nums">
                Stok: {p.stock}
              </span>
            </div>
            <span className="font-title text-title-sm text-light-on-surface line-clamp-1">
              {p.name}
            </span>
            <span className="font-title text-title-sm text-light-primary tabular-nums">
              {formatRupiah(p.price)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
