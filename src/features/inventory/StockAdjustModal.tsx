"use client";

/**
 * Modal penyesuaian stok cepat (estock / djustment) dengan pengiriman expected_stock untuk optimistic locking.
 */
import React from "react";
import type { Product } from "@/lib/constants";

export function StockAdjustModal({
  target,
  stockInput,
  minStockInput,
  stockNote,
  busy,
  errMsg,
  onStockInputChange,
  onMinStockInputChange,
  onStockNoteChange,
  onClose,
  onSubmit,
}: {
  target: Product | null;
  stockInput: string;
  minStockInput: string;
  stockNote: string;
  busy: boolean;
  errMsg: string | null;
  onStockInputChange: (v: string) => void;
  onMinStockInputChange: (v: string) => void;
  onStockNoteChange: (v: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!target) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md"
      >
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Update Stok Produk
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          {target.name} ({target.sku})
        </p>
        {errMsg ? <p className="text-body-sm text-light-error">{errMsg}</p> : null}
        <div className="grid grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Stok Baru</span>
            <input
              type="number"
              min={0}
              required
              value={stockInput}
              onChange={(e) => onStockInputChange(e.target.value)}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Stok Minimum</span>
            <input
              type="number"
              min={0}
              required
              value={minStockInput}
              onChange={(e) => onMinStockInputChange(e.target.value)}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm">Catatan Mutasi</span>
          <input
            type="text"
            value={stockNote}
            onChange={(e) => onStockNoteChange(e.target.value)}
            className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
          />
        </label>
        <div className="flex justify-end gap-gutter-sm pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-xs rounded-lg border border-light-outline-variant font-label text-label-md"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-lg py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
          >
            {busy ? "Menyimpan..." : "Simpan Stok"}
          </button>
        </div>
      </form>
    </div>
  );
}
