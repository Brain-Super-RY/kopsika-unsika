"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, type PaymentMethod } from "@/lib/kopsika";
import { MobileShell } from "@/components/MobileShell";
import { StatusBadge } from "@/components/StatusBadge";

const PAYMENT_OPTIONS: Array<{
  id: Exclude<PaymentMethod, "Tunai">;
  label: string;
  sub: string;
  badge?: string;
}> = [
  {
    id: "QRIS",
    label: "QRIS",
    sub: "Scan semua e-wallet & m-banking",
    badge: "Instan",
  },
  { id: "GoPay", label: "GoPay", sub: "Bayar via aplikasi Gojek / GoPay" },
  { id: "OVO", label: "OVO", sub: "Bayar dengan saldo OVO Cash" },
  { id: "DANA", label: "DANA", sub: "Praktis langsung dari dompet DANA" },
  { id: "ShopeePay", label: "ShopeePay", sub: "Bayar lewat ShopeePay" },
];

export default function KeranjangPage() {
  const router = useRouter();
  const { items, subtotal, hydrated, updateQty, removeItem, clearCart } =
    useCart();
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, "Tunai">>("QRIS");
  const [pickupNote, setPickupNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalCount = items.reduce((s, i) => s + i.quantity, 0);

  async function handleCheckout() {
    if (items.length === 0) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login?next=/keranjang");
        return;
      }

      const payloadItems = items.map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
        variant_label: item.variantLabel ?? null,
      }));

      const { data, error } = await supabase.rpc("create_online_order", {
        p_items: payloadItems,
        p_payment_method: paymentMethod,
        p_pickup_note: pickupNote.trim() || null,
      });

      if (error || !data?.order_id) {
        setErrorMsg(
          error?.message || "Gagal membuat pesanan. Silakan periksa stok produk."
        );
        return;
      }

      clearCart();
      router.push(`/pembayaran/${data.order_id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MobileShell hideBottomNav>
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center gap-gutter-md">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <h1 className="font-headline text-headline-sm text-light-on-surface">
          Keranjang &amp; Checkout
        </h1>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg pb-28">
        {!hydrated ? (
          <p className="font-body text-body-md text-light-on-surface-variant text-center py-8">
            Memuat keranjang...
          </p>
        ) : items.length === 0 ? (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[48px] text-light-outline">
              shopping_bag
            </span>
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Keranjang Belanja Kosong
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                Yuk pilih kebutuhan kuliah atau merchandise UNSIKA di katalog.
              </p>
            </div>
            <Link
              href="/katalog"
              className="px-gutter-lg py-gutter-sm rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Jelajahi Katalog
            </Link>
          </section>
        ) : (
          <>
            {errorMsg ? (
              <div
                role="alert"
                className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
              >
                {errorMsg}
              </div>
            ) : null}

            {/* Cart Item List */}
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-light-on-surface tabular-nums">
                  Daftar Produk ({items.length})
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Ambil di Gerai Kopsika
                </span>
              </div>

              {items.map((item) => (
                <article
                  key={`${item.productId}-${item.variantLabel || "std"}`}
                  className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex gap-gutter-md"
                >
                  <img
                    src={item.imageUrl || "/images/hero-banner.svg"}
                    alt={item.name}
                    className="w-20 h-20 rounded-lg object-cover bg-light-surface-container-low border border-light-outline-variant shrink-0"
                  />
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-title text-title-sm text-light-on-surface truncate">
                          {item.name}
                        </h3>
                        <div className="flex items-center gap-gutter-xs mt-1 flex-wrap">
                          <StatusBadge
                            label={item.isPreorder ? "Pre-Order" : "Stok Tersedia"}
                            tone={item.isPreorder ? "warning" : "success"}
                          />
                          {item.variantLabel ? (
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {item.variantLabel}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.name}`}
                        onClick={() =>
                          removeItem(item.productId, item.variantLabel)
                        }
                        className="text-light-on-surface-variant hover:text-light-error"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          delete
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-gutter-sm">
                      <span className="font-title text-title-sm text-light-primary tabular-nums">
                        {formatRupiah(item.price)}
                      </span>
                      <div className="flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          aria-label="Kurangi"
                          onClick={() =>
                            updateQty(
                              item.productId,
                              item.quantity - 1,
                              item.variantLabel
                            )
                          }
                          className="w-7 h-7 rounded-lg border border-light-outline-variant flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            remove
                          </span>
                        </button>
                        <span className="font-mono text-mono-md w-5 text-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Tambah"
                          onClick={() =>
                            updateQty(
                              item.productId,
                              item.quantity + 1,
                              item.variantLabel
                            )
                          }
                          className="w-7 h-7 rounded-lg border border-light-outline-variant flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            add
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </section>

            {/* Pickup Note */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
              <label
                htmlFor="pickup-note"
                className="font-title text-title-sm text-light-on-surface"
              >
                Catatan Pengambilan
              </label>
              <input
                id="pickup-note"
                type="text"
                value={pickupNote}
                onChange={(e) => setPickupNote(e.target.value)}
                placeholder="Contoh: Ambil siang jam 13.00 di Gerai Rektorat"
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
              />
            </section>

            {/* Payment Method */}
            <section className="flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-light-on-surface">
                Metode Pembayaran
              </h2>
              <div className="flex flex-col gap-gutter-sm">
                {PAYMENT_OPTIONS.map((opt) => {
                  const selected = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`w-full rounded-md bg-light-surface-container-lowest p-gutter-md flex items-center justify-between text-left transition-colors duration-120 ${
                        selected
                          ? "border-2 border-light-primary"
                          : "border border-light-outline-variant hover:bg-light-surface-container-low"
                      }`}
                    >
                      <div className="flex items-center gap-gutter-md">
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            selected
                              ? "border-light-primary"
                              : "border-light-outline"
                          }`}
                        >
                          {selected ? (
                            <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                          ) : null}
                        </span>
                        <div>
                          <span className="font-title text-title-sm text-light-on-surface block">
                            {opt.label}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant block">
                            {opt.sub}
                          </span>
                        </div>
                      </div>
                      {opt.badge ? (
                        <StatusBadge label={opt.badge} tone="gold" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Cost Summary */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between text-body-md text-light-on-surface-variant">
                <span>Subtotal ({totalCount} item)</span>
                <span className="tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-body-md text-light-on-surface-variant">
                <span>Biaya Pengambilan</span>
                <span className="text-success font-label">Gratis</span>
              </div>
              <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
                <span className="font-title text-title-md text-light-on-surface">
                  Total Pembayaran
                </span>
                <span className="font-headline text-headline-sm text-light-primary tabular-nums">
                  {formatRupiah(subtotal)}
                </span>
              </div>
            </section>
          </>
        )}
      </main>

      {hydrated && items.length > 0 ? (
        <footer className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <div>
            <span className="font-body text-body-sm text-light-on-surface-variant block">
              Total ({paymentMethod})
            </span>
            <span className="font-headline text-headline-sm text-light-primary tabular-nums">
              {formatRupiah(subtotal)}
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleCheckout}
            className="px-gutter-xl py-gutter-md rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg transition-colors duration-120"
          >
            {submitting ? "Memproses..." : "Bayar Sekarang"}
          </button>
        </footer>
      ) : null}
    </MobileShell>
  );
}
