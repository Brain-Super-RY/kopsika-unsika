"use client";

import React from "react";
import { formatRupiah } from "@/lib/utils";
import type { FoundMember, ReceiptData } from "./types";

export function PosCheckoutPanel({
  memberInput,
  foundMember,
  memberError,
  estPoints,
  totalQty,
  totalAmount,
  paymentMethod,
  cartEmpty,
  busy,
  lastReceipt,
  onMemberInputChange,
  onLookupMember,
  onResetMember,
  onPaymentMethodChange,
  onCompletePos,
}: {
  memberInput: string;
  foundMember: FoundMember | null;
  memberError: string | null;
  estPoints: number;
  totalQty: number;
  totalAmount: number;
  paymentMethod: "Tunai" | "QRIS";
  cartEmpty: boolean;
  busy: boolean;
  lastReceipt: ReceiptData | null;
  onMemberInputChange: (val: string) => void;
  onLookupMember: () => void;
  onResetMember: () => void;
  onPaymentMethodChange: (method: "Tunai" | "QRIS") => void;
  onCompletePos: () => void;
}) {
  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <h2 className="font-title text-title-md text-light-on-surface">
        Cari Anggota Koperasi (NIM / ID)
      </h2>
      <div className="flex gap-gutter-xs">
        <input
          type="text"
          value={memberInput}
          onChange={(e) => onMemberInputChange(e.target.value)}
          placeholder="ANG-UNSIKA-0412 atau NIM"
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

      <button
        type="button"
        disabled={busy || cartEmpty}
        onClick={onCompletePos}
        className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-50 font-label text-label-lg transition-colors duration-120"
      >
        {busy ? "Menyimpan..." : "Selesaikan Transaksi"}
      </button>

      {lastReceipt ? (
        <button
          type="button"
          onClick={() => window.print()}
          className="w-full py-gutter-sm px-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-lg flex items-center justify-center gap-gutter-xs"
        >
          <span className="material-symbols-outlined text-[18px]">print</span>
          <span>Cetak Struk (#{lastReceipt.order_code})</span>
        </button>
      ) : null}
    </section>
  );
}
