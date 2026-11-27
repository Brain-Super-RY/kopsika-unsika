import React from "react";
import { formatRupiah } from "@/lib/utils";
import type { ReceiptData } from "./types";

export function PosReceipt({ receipt }: { receipt: ReceiptData | null }) {
  if (!receipt) return null;

  return (
    <div className="hidden print-only max-w-xs mx-auto p-4 font-mono text-xs text-light-on-surface">
      <div className="text-center border-b border-dashed border-light-outline pb-2 mb-2">
        <p className="font-bold text-sm">KOPSIKA UNSIKA</p>
        <p>Gerai Gedung Rektorat Karawang</p>
        <p>Struk #{receipt.order_code}</p>
      </div>
      <div className="border-b border-dashed border-light-outline pb-2 mb-2 flex flex-col gap-1">
        {receipt.items.map((it, idx) => (
          <div key={idx} className="flex justify-between">
            <span>
              {it.name} x{it.quantity}
            </span>
            <span>{formatRupiah(it.subtotal)}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between font-bold">
        <span>TOTAL ({receipt.payment_method})</span>
        <span>{formatRupiah(receipt.total_amount)}</span>
      </div>
      {receipt.member_name ? (
        <p className="mt-2">
          Anggota: {receipt.member_name} (+{receipt.points_earned} Poin)
        </p>
      ) : null}
      <p className="text-center mt-4">Terima kasih telah berbelanja!</p>
    </div>
  );
}
