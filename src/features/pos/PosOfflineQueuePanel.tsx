"use client";

/**
 * Panel antrean transaksi POS yang tersimpan lokal saat koneksi terputus dan tombol sinkronisasi ulang ke server.
 */
import React from "react";
import { formatRupiah, formatShortDate, formatTimeWib } from "@/lib/utils";
import type { QueuedPosOrder } from "./types";

export function PosOfflineQueuePanel({
  queue,
  isOnline,
  syncing,
  onSyncAll,
  onRetryOne,
  onDiscardOne,
}: {
  queue: QueuedPosOrder[];
  isOnline: boolean;
  syncing: boolean;
  onSyncAll: () => void;
  onRetryOne: (idempotencyKey: string) => void;
  onDiscardOne: (idempotencyKey: string) => void;
}) {
  if (queue.length === 0) return null;

  return (
    <section
      aria-label="Antrean Transaksi Offline"
      className="rounded-md bg-warning-container/60 border border-warning/40 p-gutter-lg flex flex-col gap-gutter-md no-print"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-gutter-xs">
          <span className="material-symbols-outlined text-[20px] text-warning">
            cloud_off
          </span>
          <div>
            <h2 className="font-title text-title-md text-light-on-surface tabular-nums">
              Antrean Transaksi Offline ({queue.length})
            </h2>
            <p className="font-body text-body-sm text-on-warning-container">
              {isOnline
                ? "Koneksi tersedia — klik Sinkronkan Semua atau coba ulang per transaksi."
                : "Transaksi tersimpan lokal di perangkat kasir dan otomatis dikirim saat koneksi kembali."}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={!isOnline || syncing}
          onClick={onSyncAll}
          className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-50 font-label text-label-md flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">sync</span>
          <span>{syncing ? "Menyinkronkan..." : "Sinkronkan Semua"}</span>
        </button>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        {queue.map((entry) => {
          const itemCount = entry.items.reduce((s, i) => s + i.quantity, 0);
          return (
            <div
              key={entry.idempotency_key}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-mono-md font-semibold text-light-on-surface">
                    {entry.id}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    {formatShortDate(entry.created_at)} {formatTimeWib(entry.created_at)} • {itemCount} item •{" "}
                    {entry.payment_method}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                      entry.status === "failed"
                        ? "bg-light-error-container text-light-on-error-container"
                        : "bg-warning-container text-on-warning-container"
                    }`}
                  >
                    {entry.status === "failed"
                      ? `Gagal (${entry.attempts}x)`
                      : "Menunggu Koneksi"}
                  </span>
                </div>
                {entry.last_error ? (
                  <p className="font-body text-body-sm text-light-error mt-1">
                    {entry.last_error}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center gap-gutter-sm">
                <span className="font-title text-title-sm text-light-primary tabular-nums">
                  {formatRupiah(entry.total_amount)}
                </span>
                <button
                  type="button"
                  disabled={!isOnline || syncing}
                  onClick={() => onRetryOne(entry.idempotency_key)}
                  className="px-2.5 py-1 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container disabled:opacity-50 font-label text-label-sm text-light-on-surface"
                >
                  Coba Lagi
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => onDiscardOne(entry.idempotency_key)}
                  className="px-2.5 py-1 rounded-lg border border-light-error/30 bg-light-error-container/50 hover:bg-light-error-container font-label text-label-sm text-light-on-error-container"
                >
                  Hapus
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
