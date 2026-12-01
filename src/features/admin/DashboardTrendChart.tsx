/**
 * Komponen grafik batang SVG tren pendapatan 7 hari terakhir (online vs POS) di Dashboard Admin.
 */
import React from "react";
import { formatCompactRupiah, formatRupiah } from "@/lib/utils";

export interface TrendBucket {
  key: string;
  label: string;
  total: number;
}

export function DashboardTrendChart({
  buckets,
  weekTotal,
}: {
  buckets: TrendBucket[];
  weekTotal: number;
}) {
  const maxDayTotal = Math.max(1, ...buckets.map((b) => b.total));

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-title text-title-md text-light-on-surface">
            Tren Penjualan 7 Hari Terakhir
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Gabungan transaksi POS kasir dan toko daring
          </p>
        </div>
        <span className="font-title text-title-md text-light-primary tabular-nums">
          Total: {formatRupiah(weekTotal)}
        </span>
      </div>

      <div className="grid grid-cols-7 gap-gutter-md items-end h-44 pt-gutter-lg border-b border-light-outline-variant">
        {buckets.map((b, idx) => {
          const pct =
            b.total > 0
              ? Math.max(14, Math.round((b.total / maxDayTotal) * 90))
              : 6;
          const isToday = idx === buckets.length - 1;
          return (
            <div
              key={b.key}
              className="flex flex-col items-center justify-end h-full gap-1"
            >
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {b.total > 0 ? formatCompactRupiah(b.total) : "0"}
              </span>
              <div
                style={{ height: `${pct}%` }}
                className={`w-full max-w-[44px] rounded-t ${
                  isToday ? "bg-light-primary" : "bg-gold-bright"
                }`}
              />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-7 gap-gutter-md text-center">
        {buckets.map((b, idx) => (
          <span
            key={b.key}
            className={`font-label text-label-sm ${
              idx === buckets.length - 1
                ? "text-light-primary"
                : "text-light-on-surface-variant"
            }`}
          >
            {b.label}
          </span>
        ))}
      </div>
    </section>
  );
}
