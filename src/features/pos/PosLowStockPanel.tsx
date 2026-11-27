"use client";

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
        <span className="font-label text-label-sm text-light-error tabular-nums">
          {products.length} item perlu restock
        </span>
      </div>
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
    </section>
  );
}
