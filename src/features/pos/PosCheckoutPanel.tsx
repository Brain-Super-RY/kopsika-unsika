"use client";

/**
 * Panel pembayaran POS Kasir untuk memilih metode Tunai/QRIS, menghitung kembalian, dan menyelesaikan transaksi.
 */
import React from "react";
import { formatRupiah } from "@/lib/utils";
import { calculateCashChange } from "./offlineQueue";
import type { FoundMember, ReceiptData, ReceiptPaperWidth } from "./types";

export function PosCheckoutPanel({
  memberInput,
  memberInputRef,
  foundMember,
  memberError,
  estPoints,
  totalQty,
  totalAmount,
  paymentMethod,
  cashReceived,
  paperWidth,
  isOnline,
  cartEmpty,
  busy,
  lastReceipt,
  onMemberInputChange,
  onLookupMember,
  onResetMember,
  onPaymentMethodChange,
  onCashReceivedChange,
  onPaperWidthChange,
  onCompletePos,
  onPrintReceipt,
}: {
  memberInput: string;
  memberInputRef?: React.RefObject<HTMLInputElement | null>;
  foundMember: FoundMember | null;
  memberError: string | null;
  estPoints: number;
  totalQty: number;
  totalAmount: number;
  paymentMethod: "Tunai" | "QRIS";
  cashReceived: string;
  paperWidth: ReceiptPaperWidth;
  isOnline: boolean;
  cartEmpty: boolean;
  busy: boolean;
  lastReceipt: ReceiptData | null;
  onMemberInputChange: (val: string) => void;
  onLookupMember: () => void;
  onResetMember: () => void;
  onPaymentMethodChange: (method: "Tunai" | "QRIS") => void;
  onCashReceivedChange: (val: string) => void;
  onPaperWidthChange: (width: ReceiptPaperWidth) => void;
  onCompletePos: () => void;
  onPrintReceipt: () => void;
}) {
  const numericCash = cashReceived.trim() ? Number(cashReceived) : null;
  const cashCheck =
    paymentMethod === "Tunai" && totalAmount > 0
      ? calculateCashChange(totalAmount, numericCash)
      : { sufficient: true, change: 0 };

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <h2 className="font-title text-title-md text-light-on-surface">
        Cari Anggota Koperasi (NIM / ID)
      </h2>
      <div className="flex gap-gutter-xs">
        <input
          ref={memberInputRef}
          type="text"
          value={memberInput}
          onChange={(e) => onMemberInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onLookupMember();
            }
          }}
          placeholder="ANG-UNSIKA-0412 atau NIM (F4)"
          className="flex-1 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-md text-light-on-surface"
        />
        <button
          type="button"
          onClick={onLookupMember}
          className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand font-label text-label-md"
        >
          Cek
        </button>
      </div>

      {foundMember ? (
        <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center justify-between">
          <span className="font-label text-label-sm">
            Anggota ditemukan: {foundMember.full_name} (+{estPoints} Poin)
          </span>
          <button
            type="button"
            onClick={onResetMember}
            className="text-xs underline"
          >
            Reset
          </button>
        </div>
      ) : memberError ? (
        <p className="font-body text-body-sm text-light-error">{memberError}</p>
      ) : null}

      <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
        <div className="flex justify-between text-body-md text-light-on-surface-variant">
          <span>Total Item</span>
          <span className="tabular-nums">{totalQty} pcs</span>
        </div>
        <div className="flex justify-between text-body-md text-light-on-surface-variant">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatRupiah(totalAmount)}</span>
        </div>
        <div className="flex justify-between items-baseline pt-gutter-xs">
          <span className="font-title text-title-md text-light-on-surface">
            Total Tagihan
          </span>
          <span className="font-headline text-headline-md text-light-primary tabular-nums">
            {formatRupiah(totalAmount)}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">
          Metode Pembayaran
        </span>
        <div className="grid grid-cols-2 gap-gutter-sm">
          {(["Tunai", "QRIS"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onPaymentMethodChange(m)}
              className={`py-gutter-sm rounded-lg border font-label text-label-lg transition-colors duration-120 ${
                paymentMethod === m
                  ? "border-light-primary bg-light-primary-container/40 text-light-on-primary-container"
                  : "border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {paymentMethod === "Tunai" && totalAmount > 0 ? (
        <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pos-cash-received"
              className="font-label text-label-sm text-light-on-surface"
            >
              Uang Diterima (Rp)
            </label>
            {cashReceived ? (
              <button
                type="button"
                onClick={() => onCashReceivedChange("")}
                className="font-label text-[11px] text-light-primary underline"
              >
                Reset
              </button>
            ) : null}
          </div>
          <input
            id="pos-cash-received"
            type="number"
            min={0}
            step={500}
            value={cashReceived}
            onChange={(e) => onCashReceivedChange(e.target.value)}
            placeholder={`${totalAmount} (kosong = uang pas)`}
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-md text-light-on-surface tabular-nums"
          />
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onCashReceivedChange(String(totalAmount))}
              className="py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-secondary-container/60 font-label text-[11px] text-light-on-surface"
            >
              Pas
            </button>
            {[20000, 50000, 100000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onCashReceivedChange(String(preset))}
                className="py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-secondary-container/60 font-label text-[11px] text-light-on-surface tabular-nums"
              >
                {preset / 1000}rb
              </button>
            ))}
          </div>
          {numericCash !== null && numericCash > 0 ? (
            <div className="flex justify-between items-center pt-1 text-body-sm">
              <span className="text-light-on-surface-variant">
                {cashCheck.sufficient ? "Kembalian" : "Uang Kurang"}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  cashCheck.sufficient ? "text-success" : "text-light-error"
                }`}
              >
                {formatRupiah(cashCheck.change)}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        disabled={busy || cartEmpty || !cashCheck.sufficient}
        onClick={onCompletePos}
        className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-50 font-label text-label-lg transition-colors duration-120"
      >
        {busy
          ? "Menyimpan..."
          : !isOnline
          ? "Simpan ke Antrean Offline (F8)"
          : "Selesaikan Transaksi (F8)"}
      </button>

      {lastReceipt ? (
        <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Lebar Kertas Thermal
            </span>
            <div className="inline-flex rounded-lg border border-light-outline-variant overflow-hidden">
              {(["58mm", "80mm"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onPaperWidthChange(w)}
                  className={`px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    paperWidth === w
                      ? "bg-light-primary text-light-on-primary"
                      : "bg-light-surface-container-low text-light-on-surface-variant"
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onPrintReceipt}
            className="w-full py-gutter-sm px-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-lg flex items-center justify-center gap-gutter-xs"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            <span>Cetak Struk (#{lastReceipt.order_code})</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
