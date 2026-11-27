"use client";

import React from "react";
import type { ProductCategory } from "@/lib/constants";

export interface ProductFormValues {
  sku: string;
  name: string;
  category: ProductCategory;
  price: string;
  stock: string;
  minStock: string;
  isPreorder: boolean;
  preorderEstimate: string;
  description: string;
}

export function ProductFormModal({
  open,
  editingId,
  values,
  busy,
  errMsg,
  onChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editingId: string | null;
  values: ProductFormValues;
  busy: boolean;
  errMsg: string | null;
  onChange: (patch: Partial<ProductFormValues>) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-lg rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md max-h-[90vh] overflow-y-auto"
      >
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          {editingId ? "Edit Produk" : "Tambah Produk Baru"}
        </h2>
        {errMsg ? <p className="text-body-sm text-light-error">{errMsg}</p> : null}

        <div className="grid grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">SKU</span>
            <input
              type="text"
              required
              value={values.sku}
              onChange={(e) => onChange({ sku: e.target.value })}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Kategori</span>
            <select
              value={values.category}
              onChange={(e) =>
                onChange({ category: e.target.value as ProductCategory })
              }
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
            >
              <option value="ATK">ATK</option>
              <option value="Merchandise">Merchandise</option>
              <option value="Kebutuhan Kuliah">Kebutuhan Kuliah</option>
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm">Nama Produk</span>
          <input
            type="text"
            required
            value={values.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
          />
        </label>

        <div className="grid grid-cols-3 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Harga (Rp)</span>
            <input
              type="number"
              min={0}
              required
              value={values.price}
              onChange={(e) => onChange({ price: e.target.value })}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Stok Awal</span>
            <input
              type="number"
              min={0}
              required
              value={values.stock}
              onChange={(e) => onChange({ stock: e.target.value })}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Stok Min</span>
            <input
              type="number"
              min={0}
              required
              value={values.minStock}
              onChange={(e) => onChange({ minStock: e.target.value })}
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
            />
          </label>
        </div>

        <label className="flex items-center gap-gutter-sm">
          <input
            type="checkbox"
            checked={values.isPreorder}
            onChange={(e) => onChange({ isPreorder: e.target.checked })}
            className="rounded border-light-outline-variant text-light-primary"
          />
          <span className="font-label text-label-md">
            Aktifkan Mode Pre-Order
          </span>
        </label>

        {values.isPreorder ? (
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Estimasi Pre-Order</span>
            <input
              type="text"
              value={values.preorderEstimate}
              onChange={(e) => onChange({ preorderEstimate: e.target.value })}
              placeholder="Estimasi 7 hari kerja"
              className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
            />
          </label>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm">Deskripsi</span>
          <textarea
            rows={3}
            value={values.description}
            onChange={(e) => onChange({ description: e.target.value })}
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
            {busy ? "Menyimpan..." : "Simpan Produk"}
          </button>
        </div>
      </form>
    </div>
  );
}
