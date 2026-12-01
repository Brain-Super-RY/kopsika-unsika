/**
 * Komponen struk thermal POS (mendukung lebar kertas 58mm dan 80mm) untuk dicetak langsung dari browser kasir.
 */
import React from "react";
import { formatRupiah, formatShortDate, formatTimeWib } from "@/lib/utils";
import type { ReceiptData, ReceiptPaperWidth } from "./types";

export function PosReceipt({
  receipt,
  paperWidth = "58mm",
  cashierName,
}: {
  receipt: ReceiptData | null;
  paperWidth?: ReceiptPaperWidth;
  cashierName?: string;
}) {
  if (!receipt) return null;

  const widthClass = paperWidth === "80mm" ? "receipt-80mm" : "receipt-58mm";
  const resolvedCashier = receipt.cashier_name || cashierName || "Petugas Kasir";

  return (
    <div
      className={`hidden print-only ${widthClass} font-mono text-black bg-white`}
      data-paper-width={paperWidth}
    >
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <p className="font-bold tracking-wide">KOPSIKA UNSIKA</p>
        <p>Gerai Gedung Rektorat Karawang</p>
        <p>Telp: (0267) 641177 • Koperasi Mahasiswa</p>
      </div>

      <div className="border-b border-dashed border-black pb-2 mb-2 flex flex-col gap-0.5">
        <div className="flex justify-between gap-2">
          <span>No. Struk</span>
          <span className="font-bold">#{receipt.order_code}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Waktu</span>
          <span>
            {formatShortDate(receipt.created_at)} {formatTimeWib(receipt.created_at)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Kasir</span>
          <span>{resolvedCashier}</span>
        </div>
        {receipt.is_offline_receipt ? (
          <p className="font-bold text-center mt-1 border border-black py-0.5">
            [ANTREAN OFFLINE — BELUM SINKRON]
          </p>
        ) : null}
      </div>

      <div className="border-b border-dashed border-black pb-2 mb-2 flex flex-col gap-1">
        {receipt.items.map((it, idx) => (
          <div key={idx} className="flex flex-col">
            <span className="font-semibold">{it.name}</span>
            <div className="flex justify-between tabular-nums">
              <span>
                {it.quantity} x {formatRupiah(it.unit_price)}
              </span>
              <span>{formatRupiah(it.subtotal)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-0.5 border-b border-dashed border-black pb-2 mb-2 tabular-nums">
        <div className="flex justify-between font-bold">
          <span>TOTAL ({receipt.payment_method})</span>
          <span>{formatRupiah(receipt.total_amount)}</span>
        </div>
        {receipt.payment_method === "Tunai" &&
        typeof receipt.cash_received === "number" &&
        receipt.cash_received > 0 ? (
          <>
            <div className="flex justify-between">
              <span>TUNAI</span>
              <span>{formatRupiah(receipt.cash_received)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>KEMBALI</span>
              <span>{formatRupiah(receipt.cash_change ?? 0)}</span>
            </div>
          </>
        ) : null}
      </div>

      {receipt.member_name ? (
        <div className="border-b border-dashed border-black pb-2 mb-2">
          <p>Anggota: {receipt.member_name}</p>
          {receipt.member_code ? <p>ID: {receipt.member_code}</p> : null}
          <p>Poin Transaksi: +{receipt.points_earned} Poin</p>
        </div>
      ) : null}

      <div className="text-center mt-2">
        <p>Terima kasih telah berbelanja di Kopsika!</p>
        <p>Simpan struk ini sebagai bukti sah transaksi.</p>
      </div>
    </div>
  );
}
