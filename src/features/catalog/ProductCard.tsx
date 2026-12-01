"use client";

/**
 * Kartu produk katalog yang menampilkan foto, badge stok/pre-order, harga Rupiah, dan tombol cepat tambah ke keranjang.
 */
import React from "react";
import Link from "next/link";
import type { Product } from "@/lib/constants";
import { formatRupiah, getStockStatus } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function ProductCard({
  product,
  justAdded,
  onAdd,
}: {
  product: Product;
  justAdded: boolean;
  onAdd: (p: Product) => void;
}) {
  const status = getStockStatus(product);
  const disabled = !product.is_preorder && product.stock <= 0;
  const badgeTone =
    status.tone === "preorder"
      ? "warning"
      : status.tone === "tersedia"
      ? "success"
      : "error";

  return (
    <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col justify-between">
      <div>
        <Link
          href={`/produk/${product.id}`}
          className="block relative aspect-[4/3] bg-light-surface-container-low"
        >
          <img
            src={product.image_url || "/images/hero-banner.jpg"}
            alt={product.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-2 left-2">
            <StatusBadge label={status.label} tone={badgeTone} />
          </div>
        </Link>
        <div className="p-gutter-md flex flex-col gap-gutter-xs">
          <Link href={`/produk/${product.id}`}>
            <h3 className="font-title text-title-sm text-light-on-surface line-clamp-2 hover:text-light-primary">
              {product.name}
            </h3>
          </Link>
          <span className="font-title text-title-md text-light-primary tabular-nums">
            {formatRupiah(product.price)}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {product.is_preorder
              ? product.preorder_estimate || "Pre-Order Kopsika"
              : product.stock <= 0
              ? "Stok Habis"
              : product.stock <= product.min_stock
              ? `Stok Menipis (${product.stock})`
              : `Stok Tersedia (${product.stock})`}
          </span>
        </div>
      </div>

      <div className="px-gutter-md pb-gutter-md">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onAdd(product)}
          className={`w-full py-gutter-xs px-gutter-sm rounded-lg font-label text-label-md transition-colors duration-120 flex items-center justify-center gap-1 ${
            disabled
              ? "bg-light-surface-container text-light-outline cursor-not-allowed"
              : justAdded
              ? "bg-success text-on-success"
              : product.is_preorder
              ? "bg-light-primary text-light-on-primary hover:bg-light-on-primary-container"
              : "bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand"
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            {justAdded ? "check" : "add"}
          </span>
          <span>{justAdded ? "Ditambahkan" : "Tambah"}</span>
        </button>
      </div>
    </article>
  );
}
