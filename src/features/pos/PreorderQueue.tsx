"use client";

/**
 * Panel antrean pesanan toko daring & pre-order di halaman Kasir dengan filter status dan tombol update progres pesanan.
 */
import React, { useMemo, useState } from "react";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { formatRupiah, formatShortDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { PreorderQueueItem } from "./types";

type PreorderFilter =
  | "semua"
  | "dibayar"
  | "diproses"
  | "siap_diambil"
  | "menunggu_pembayaran";

const PREORDER_FILTERS: Array<{ key: PreorderFilter; label: string }> = [
  { key: "semua", label: "Semua" },
  { key: "dibayar", label: "Siap Diproses" },
  { key: "diproses", label: "Diproses" },
  { key: "siap_diambil", label: "Siap Diambil" },
  { key: "menunggu_pembayaran", label: "Menunggu Bayar" },
];

export function PreorderQueue({
  preorders,
  busy,
  onRefresh,
  onAdvanceOrder,
}: {
  preorders: PreorderQueueItem[];
  busy: boolean;
  onRefresh: () => void;
  onAdvanceOrder: (orderId: string, nextStatus: OrderStatus) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<PreorderFilter>("semua");
  const paidCount = preorders.filter((p) => p.status === "dibayar").length;

  const countsByStatus = useMemo(() => {
    const map: Record<PreorderFilter, number> = {
      semua: preorders.length,
      dibayar: 0,
      diproses: 0,
      siap_diambil: 0,
      menunggu_pembayaran: 0,
    };
    for (const po of preorders) {
      if (po.status in map) {
        map[po.status as PreorderFilter] += 1;
      }
    }
    return map;
  }, [preorders]);

  const filtered = useMemo(
    () =>
      statusFilter === "semua"
        ? preorders
        : preorders.filter((p) => p.status === statusFilter),
    [preorders, statusFilter]
  );

  return (
    <section className="flex flex-col gap-gutter-lg no-print">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Daftar Pesanan Pre-Order Siap Diproses
            </h1>
            <StatusBadge
              label={`${paidCount} Siap Diproses`}
              tone={paidCount > 0 ? "gold" : "success"}
            />
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Kelola konfirmasi pembayaran dan serah terima pesanan toko daring.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
        >
          Muat Ulang
        </button>
      </div>

      <div className="flex flex-wrap gap-gutter-xs">
        {PREORDER_FILTERS.map((f) => {
          const active = statusFilter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm border transition-colors duration-120 tabular-nums ${
                active
                  ? "bg-light-primary text-light-on-primary border-light-primary"
                  : "bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:bg-light-secondary-container"
              }`}
            >
              {f.label} ({countsByStatus[f.key]})
            </button>
          );
        })}
      </div>

      {preorders.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Semua pesanan toko daring telah selesai diproses.
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Tidak ada pesanan pada filter status ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {filtered.map((po) => {
            const meta = ORDER_STATUS_META[po.status];
            return (
              <article
                key={po.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-mono-md text-light-primary block">
                        #{po.order_code}
                      </span>
                      <h2 className="font-title text-title-md text-light-on-surface">
                        {po.customer_name}
                      </h2>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {po.customer_code ? `${po.customer_code} • ` : ""}
                        {formatShortDate(po.created_at)} • {po.payment_method}
                      </span>
                    </div>
                    <StatusBadge label={meta.label} tone={meta.tone} />
                  </div>

                  <ul className="rounded-lg bg-light-surface-container-low p-gutter-sm flex flex-col gap-1 text-body-sm">
                    {po.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>
                          {it.product_name}
                          {it.variant_label ? ` (${it.variant_label})` : ""}
                        </span>
                        <span className="font-mono tabular-nums">
                          x{it.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {po.pickup_note ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant italic">
                      Catatan: &ldquo;{po.pickup_note}&rdquo;
                    </p>
                  ) : null}
                </div>

                <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm flex-wrap">
                  <span className="font-title text-title-md text-light-primary tabular-nums">
                    {formatRupiah(po.total_amount)}
                  </span>
                  <div className="flex gap-gutter-xs flex-wrap">
                    {po.status === "menunggu_pembayaran" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAdvanceOrder(po.id, "dibayar")}
                        className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Konfirmasi Bayar
                      </button>
                    ) : null}
                    {po.status === "dibayar" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAdvanceOrder(po.id, "diproses")}
                        className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                      >
                        Proses Pesanan
                      </button>
                    ) : null}
                    {po.status === "diproses" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAdvanceOrder(po.id, "siap_diambil")}
                        className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Siap Diambil
                      </button>
                    ) : null}
                    {po.status === "siap_diambil" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAdvanceOrder(po.id, "selesai")}
                        className="px-gutter-md py-gutter-xs rounded-lg bg-success text-on-success font-label text-label-sm"
                      >
                        Selesaikan Serah Terima
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAdvanceOrder(po.id, "dibatalkan")}
                      className="px-gutter-sm py-gutter-xs rounded-lg border border-light-outline-variant text-light-error font-label text-label-sm"
                    >
                      Batalkan
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
