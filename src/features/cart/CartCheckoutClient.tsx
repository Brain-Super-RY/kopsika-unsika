"use client";

/**
 * Halaman Keranjang & Checkout (`/keranjang`).
 * Menyinkronkan keranjang dengan produk terbaru dari DB, mengirim order ke
 * `POST /api/orders` dengan idempotency key, lalu mengarahkan ke `/pembayaran/[id]`.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ONLINE_PAYMENT_OPTIONS,
  type PaymentMethod,
} from "@/lib/constants";
import { formatRupiah } from "@/lib/utils";
import { MobileShell } from "@/components/layout/MobileShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { type ReconcilableProduct, useCart } from "./CartContext";
import { CartItemCard } from "./CartItemCard";

export function CartCheckoutClient({
  latestProducts,
}: {
  latestProducts?: ReconcilableProduct[];
} = {}) {
  const router = useRouter();
  const {
    items,
    subtotal,
    hydrated,
    isAuthenticated,
    updateQty,
    removeItem,
    clearCart,
    reconcileWithProducts,
  } = useCart();
  const reconciledRef = useRef(false);

  useEffect(() => {
    if (
      !hydrated ||
      !isAuthenticated ||
      !latestProducts ||
      reconciledRef.current
    ) {
      return;
    }
    reconciledRef.current = true;
    reconcileWithProducts(latestProducts);
  }, [hydrated, isAuthenticated, latestProducts, reconcileWithProducts]);

  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, "Tunai">>("QRIS");
  const [pickupNote, setPickupNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stockConflict, setStockConflict] = useState(false);
  const [refreshingCart, setRefreshingCart] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const idemRef = useRef<{ sig: string; key: string } | null>(null);

  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  const cartSignature = useMemo(
    () =>
      JSON.stringify({
        items: items.map((i) => [
          i.productId,
          i.quantity,
          i.variantLabel ?? "",
        ]),
        paymentMethod,
        pickupNote: pickupNote.trim(),
      }),
    [items, paymentMethod, pickupNote]
  );

  async function handleRefreshCartStock() {
    setRefreshingCart(true);
    try {
      const supabase = createClient();
      const { data: fresh } = await supabase
        .from("products")
        .select("id, sku, name, price, image_url, is_preorder, stock, is_active")
        .eq("is_active", true);
      if (fresh) {
        reconcileWithProducts(fresh as ReconcilableProduct[]);
      }
      setErrorMsg(null);
      setStockConflict(false);
      setNoticeMsg(
        "Stok dan isi keranjang Anda telah diperbarui sesuai ketersediaan terbaru."
      );
      router.refresh();
    } finally {
      setRefreshingCart(false);
    }
  }

  async function handleCheckout() {
    if (items.length === 0 || submittingRef.current) return;
    submittingRef.current = true;
    setErrorMsg(null);
    setNoticeMsg(null);
    setStockConflict(false);
    setSubmitting(true);
    try {
      if (!idemRef.current || idemRef.current.sig !== cartSignature) {
        const gen =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        idemRef.current = { sig: cartSignature, key: gen };
      }

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({
            product_id: item.productId,
            quantity: item.quantity,
            variant_label: item.variantLabel ?? null,
          })),
          payment_method: paymentMethod,
          pickup_note: pickupNote.trim() || null,
          idempotency_key: idemRef.current.key,
        }),
      });

      if (res.status === 401) {
        router.push("/login?next=/keranjang");
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.order_id) {
        idemRef.current = null;
        setStockConflict(res.status === 409);
        setErrorMsg(
          data?.error ||
            "Mohon maaf, pesanan belum dapat diproses saat ini. Silakan periksa kembali ketersediaan stok produk Anda."
        );
        return;
      }

      idemRef.current = null;
      clearCart();
      router.push(`/pembayaran/${data.order_id}`);
    } catch {
      setStockConflict(false);
      setErrorMsg(
        "Mohon maaf, koneksi sedang terganggu. Silakan tekan Bayar Sekarang kembali beberapa saat lagi."
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <MobileShell hideBottomNav>
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center gap-gutter-md">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface"
        >
          <span className="material-symbols-outlined text-[20px]">
            arrow_back
          </span>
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
          <>
            {noticeMsg ? (
              <div className="rounded-lg bg-warning-container text-on-warning-container border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm">
                {noticeMsg}
              </div>
            ) : null}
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
          </>
        ) : (
          <>
            {noticeMsg ? (
              <div className="rounded-lg bg-warning-container text-on-warning-container border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm">
                {noticeMsg}
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="rounded-lg bg-light-error-container text-light-on-error-container border border-light-error/30 px-gutter-md py-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5">
                    info
                  </span>
                  <p className="font-body text-body-sm leading-relaxed">
                    {errorMsg}
                  </p>
                </div>
                {stockConflict ? (
                  <div className="pl-7">
                    <button
                      type="button"
                      disabled={refreshingCart}
                      onClick={handleRefreshCartStock}
                      className="px-gutter-md py-1.5 rounded-lg bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-secondary-container disabled:opacity-60"
                    >
                      {refreshingCart
                        ? "Memperbarui stok..."
                        : "Perbarui Stok Keranjang"}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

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
                <CartItemCard
                  key={`${item.productId}-${item.variantLabel || "std"}`}
                  item={item}
                  onUpdateQty={updateQty}
                  onRemove={removeItem}
                />
              ))}
            </section>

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

            <section className="flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-light-on-surface">
                Metode Pembayaran
              </h2>
              <div className="flex flex-col gap-gutter-sm">
                {ONLINE_PAYMENT_OPTIONS.map((opt) => {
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
