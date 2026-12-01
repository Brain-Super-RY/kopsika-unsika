"use client";

/**
 * Tabel riwayat mutasi stok (inventory_logs) untuk memantau setiap penjualan, restock, penyesuaian, dan pembatalan.
 */
import React, { useMemo, useState } from "react";
import { formatShortDate, formatTimeWib } from "@/lib/utils";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";

export type InventoryLogReason =
  | "sale_online"
  | "sale_pos"
  | "restock"
  | "adjustment"
  | "cancel_restore";

export interface InventoryLogRow {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  change_qty: number;
  stock_after: number;
  reason: InventoryLogReason;
  actor_name: string;
  note: string | null;
  created_at: string;
}

const REASON_META: Record<
  InventoryLogReason,
  { label: string; tone: BadgeTone }
> = {
  sale_online: { label: "Toko Daring", tone: "gold" },
  sale_pos: { label: "Kasir POS", tone: "warning" },
  restock: { label: "Stok Masuk", tone: "success" },
  adjustment: { label: "Penyesuaian", tone: "neutral" },
  cancel_restore: { label: "Batal / Kembali", tone: "error" },
};

const FILTER_OPTIONS: Array<"Semua" | InventoryLogReason> = [
  "Semua",
  "restock",
  "sale_pos",
  "sale_online",
  "adjustment",
  "cancel_restore",
];

export function InventoryLogsTable({ logs }: { logs: InventoryLogRow[] }) {
  const [reasonFilter, setReasonFilter] = useState<"Semua" | InventoryLogReason>(
    "Semua"
  );

  const filtered = useMemo(
    () =>
      reasonFilter === "Semua"
        ? logs
        : logs.filter((l) => l.reason === reasonFilter),
    [logs, reasonFilter]
  );

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="flex items-center gap-gutter-sm flex-wrap">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setReasonFilter(opt)}
            className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-120 ${
              reasonFilter === opt
                ? "bg-light-primary text-light-on-primary"
                : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant"
            }`}
          >
            {opt === "Semua" ? "Semua Mutasi" : REASON_META[opt].label}
          </button>
        ))}
      </div>

      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            Belum ada riwayat mutasi stok untuk filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Waktu
                  </th>
                  <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Produk
                  </th>
                  <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Jenis
                  </th>
                  <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                    Perubahan
                  </th>
                  <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                    Stok Akhir
                  </th>
                  <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Petugas
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Catatan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((row) => {
                  const meta = REASON_META[row.reason] ?? {
                    label: row.reason,
                    tone: "neutral" as BadgeTone,
                  };
                  return (
                    <tr key={row.id}>
                      <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                        <span className="font-body text-body-sm text-light-on-surface block">
                          {formatShortDate(row.created_at)}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {formatTimeWib(row.created_at)}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-title text-title-sm text-light-on-surface block">
                          {row.product_name}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {row.product_sku}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <StatusBadge label={meta.label} tone={meta.tone} />
                      </td>
                      <td
                        className={`px-gutter-md py-gutter-md text-right font-mono text-mono-md tabular-nums ${
                          row.change_qty >= 0 ? "text-success" : "text-light-error"
                        }`}
                      >
                        {row.change_qty >= 0
                          ? `+${row.change_qty}`
                          : row.change_qty}
                      </td>
                      <td className="px-gutter-md py-gutter-md text-right font-mono text-mono-md tabular-nums">
                        {row.stock_after}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {row.actor_name}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {row.note || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
