"use client";

/**
 * Tampilan detail produk beserta pemilih varian ukuran (khusus jaket almamater), pengatur jumlah, dan sinkronisasi stok realtime.
 */
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { APPAREL_SIZES, type Product } from "@/lib/constants";
import { calculatePoints, formatRupiah, getStockStatus } from "@/lib/utils";
import { CartNavButton, MobileShell } from "@/components/layout/MobileShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useCart } from "@/features/cart/CartContext";

export function ProductDetailClient({
  product: initialProduct,
}: {
  product: Product;
}) {
  const router = useRouter();
  const { addItem, isAuthenticated, authResolved } = useCart();
  const [product, setProduct] = useState<Product>(initialProduct);
  const [qty, setQty] = useState(1);
  const needsSize = product.slug.includes("jaket");
  const [variant, setVariant] = useState(needsSize ? "Ukuran L" : "");
  const [addedToast, setAddedToast] = useState(false);

  const refreshProduct = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*")
      .eq("id", initialProduct.id)
      .maybeSingle();
    if (data) {
      setProduct(data as Product);
    }
  }, [initialProduct.id]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`kopsika-product-${initialProduct.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "products",
          filter: `id=eq.${initialProduct.id}`,
        },
        (payload) => {
          const updated = payload.new as Product | null;
          if (updated?.id) setProduct(updated);
        }
      )
      .subscribe();

    const onRefresh = () => {
      if (document.visibilityState === "visible") {
        void refreshProduct();
      }
    };
    window.addEventListener("focus", onRefresh);
    window.addEventListener("pageshow", onRefresh);
    document.addEventListener("visibilitychange", onRefresh);

    return () => {
      window.removeEventListener("focus", onRefresh);
      window.removeEventListener("pageshow", onRefresh);
      document.removeEventListener("visibilitychange", onRefresh);
      void supabase.removeChannel(channel);
    };
  }, [initialProduct.id, refreshProduct]);

  const stockInfo = getStockStatus(product);
  const maxQty = product.is_preorder ? 99 : Math.max(1, product.stock);
  const outOfStock = !product.is_preorder && product.stock <= 0;
  const estPoints = calculatePoints(product.price * qty);

  function addCurrentToCart() {
    addItem(
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        price: product.price,
        imageUrl: product.image_url,
        isPreorder: product.is_preorder,
        stock: product.stock,
        variantLabel: variant || undefined,
      },
      qty
    );
  }

  function handleAddOnly() {
    if (outOfStock) return;
    if (authResolved && !isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/produk/${product.id}`)}`);
      return;
    }
    addCurrentToCart();
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 1600);
  }

  function handleBuyNow() {
    if (outOfStock) return;
    if (authResolved && !isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/produk/${product.id}`)}`);
      return;
    }
    addCurrentToCart();
    router.push("/keranjang");
  }

  return (
    <MobileShell hideBottomNav>
      <header className="sticky top-0 z-20 bg-light-surface/95 backdrop-blur border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <span className="font-title text-title-md text-light-on-surface">
          Detail Produk
        </span>
        <CartNavButton />
      </header>

      <main className="flex-1 pb-24">
        <div className="bg-light-surface-container-low border-b border-light-outline-variant">
          <img
            src={product.image_url || "/images/hero-banner.jpg"}
            alt={product.name}
            className="w-full h-72 object-cover"
          />
        </div>

        <div className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <StatusBadge
                label={stockInfo.label}
                tone={
                  stockInfo.tone === "preorder"
                    ? "warning"
                    : stockInfo.tone === "tersedia"
                    ? "success"
                    : "error"
                }
              />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {product.category} •{" "}
                <span className="font-mono">{product.sku}</span>
              </span>
            </div>

            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              {product.name}
            </h1>

            <div className="flex items-baseline justify-between pt-gutter-xs">
              <span className="font-headline text-headline-md text-light-primary tabular-nums">
                {formatRupiah(product.price)}
              </span>
              <span
                className={`font-label text-label-md tabular-nums ${
                  outOfStock ? "text-light-error" : "text-success"
                }`}
              >
                {product.is_preorder
                  ? "Slot Pre-Order Tersedia"
                  : outOfStock
                  ? "Stok Habis"
                  : `Tersedia ${product.stock} unit`}
              </span>
            </div>
          </section>

          {needsSize ? (
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <span className="font-title text-title-sm text-light-on-surface">
                Pilih Ukuran
              </span>
              <div className="grid grid-cols-4 gap-gutter-xs">
                {APPAREL_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setVariant(s)}
                    className={`py-gutter-xs px-gutter-xs rounded-lg border font-label text-label-sm transition-colors duration-120 ${
                      variant === s
                        ? "border-light-primary bg-light-primary-container/40 text-light-on-primary-container"
                        : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant"
                    }`}
                  >
                    {s.replace("Ukuran ", "")}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between">
            <span className="font-title text-title-sm text-light-on-surface">
              Jumlah Pesanan
            </span>
            <div className="flex items-center gap-gutter-md">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Kurangi jumlah"
                className="w-8 h-8 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  remove
                </span>
              </button>
              <span className="font-mono text-mono-md text-light-on-surface w-6 text-center tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                aria-label="Tambah jumlah"
                className="w-8 h-8 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </button>
            </div>
          </section>

          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-light-on-surface">
              Deskripsi Produk
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
              {product.description}
            </p>
            <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[18px] text-light-primary">
                  schedule
                </span>
                <span>
                  {product.is_preorder
                    ? `${product.preorder_estimate || "Estimasi 7 hari kerja"} di gerai Kopsika`
                    : "Siap diambil di Gerai Kopsika Gedung Rektorat setelah pembayaran"}
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[18px] text-success">
                  stars
                </span>
                <span>
                  Anggota Koperasi mendapatkan{" "}
                  <strong className="text-light-primary tabular-nums">
                    +{estPoints} Poin
                  </strong>{" "}
                  belanja
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-lg py-gutter-md flex items-center gap-gutter-sm">
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleAddOnly}
          className="flex-1 py-gutter-md px-gutter-md rounded-lg border border-light-primary text-light-primary hover:bg-light-surface-container-low disabled:opacity-50 font-label text-label-lg transition-colors duration-120"
        >
          {addedToast ? "Masuk Keranjang ✓" : "Tambah ke Keranjang"}
        </button>
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleBuyNow}
          className="flex-1 py-gutter-md px-gutter-md rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-50 font-label text-label-lg transition-colors duration-120"
        >
          {product.is_preorder ? "Pre-Order Sekarang" : "Beli Sekarang"}
        </button>
      </footer>
    </MobileShell>
  );
}
