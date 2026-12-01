"use client";

/**
 * Panel daftar produk berstok menipis atau habis agar kasir dapat segera melapor ke admin untuk restock.
 */
import React from "react";
import type { Product } from "@/lib/constants";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function PosLowStockPanel({
  products,
}: {
  products: Product[];
}) {
  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between">
        <h2 className="font-title text-title-md text-light-on-surface">
          Pantauan Stok Real-Time (Stok Menipis)
        </h2>
        <span
          className={`font-label text-label-sm tabular-nums ${
            products.length > 0 ? "text-light-error" : "text-success"
          }`}
        >
          {products.length > 0
            ? `${products.length} item perlu restock`
            : "Stok aman"}
        </span>
      </div>
      {products.length === 0 ? (
        <p className="font-body text-body-sm text-light-on-surface-variant rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm">
          Semua stok produk aktif dalam kondisi aman.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          {products.map((p) => (
            <div
              key={p.id}
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="font-title text-title-sm text-light-on-surface truncate">
                  {p.name}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  Sisa {p.stock} unit
                </span>
              </div>
              <StatusBadge label="Menipis" tone="error" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
