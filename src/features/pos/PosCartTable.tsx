"use client";

/**
 * Tabel keranjang transaksi di layar Kasir POS untuk mengubah jumlah item, melihat subtotal, dan menghapus baris barang.
 */
import React from "react";
import { formatRupiah } from "@/lib/utils";
import type { PosLineItem } from "./types";

export function PosCartTable({
  cart,
  onUpdateQty,
}: {
  cart: PosLineItem[];
  onUpdateQty: (productId: string, qty: number) => void;
}) {
  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
      <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
        <h2 className="font-title text-title-md text-light-on-surface">
          Daftar Barang Dipindai
        </h2>
        <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
          {cart.length} jenis barang
        </span>
      </div>
      {cart.length === 0 ? (
        <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Pilih produk di atas atau pindai SKU untuk mulai transaksi kasir.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Nama Barang
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Qty
                </th>
                <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                  Harga
                </th>
                <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                  Subtotal
                </th>
                <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                  Hapus
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {cart.map((line) => (
                <tr key={line.product.id}>
                  <td className="px-gutter-lg py-gutter-md">
                    <span className="font-title text-title-sm text-light-on-surface block">
                      {line.product.name}
                    </span>
                    <span className="font-mono text-[12px] text-light-on-surface-variant">
                      {line.product.sku}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <div className="inline-flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(line.product.id, line.quantity - 1)
                        }
                        className="w-7 h-7 rounded border border-light-outline-variant flex items-center justify-center"
                      >
                        -
                      </button>
                      <span className="font-mono text-mono-md w-6 text-center tabular-nums">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(line.product.id, line.quantity + 1)
                        }
                        className="w-7 h-7 rounded border border-light-outline-variant flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right font-body text-body-md tabular-nums">
                    {formatRupiah(line.product.price)}
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right font-title text-title-sm text-light-primary tabular-nums">
                    {formatRupiah(line.product.price * line.quantity)}
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(line.product.id, 0)}
                      aria-label={`Hapus ${line.product.name}`}
                      className="text-light-on-surface-variant hover:text-light-error"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        delete
                      </span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
