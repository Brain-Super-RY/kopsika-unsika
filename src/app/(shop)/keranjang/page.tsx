/**
 * Halaman Keranjang & Checkout (/keranjang).
 * Mewajibkan user login, lalu mengambil data produk terbaru dari Supabase untuk menyinkronkan harga dan stok sebelum checkout.
 */
import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { MobileShell } from "@/components/layout/MobileShell";
import { CartCheckoutClient } from "@/features/cart/CartCheckoutClient";
import type { ReconcilableProduct } from "@/features/cart/cartStorage";

export const dynamic = "force-dynamic";

export default async function KeranjangPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <MobileShell activeTab="beranda">
        <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
          <h1 className="font-headline text-headline-sm text-light-on-surface">
            Keranjang &amp; Checkout
          </h1>
          <Link
            href="/katalog"
            className="font-label text-label-md text-light-primary hover:underline"
          >
            Lihat Katalog
          </Link>
        </header>

        <main className="px-gutter-lg py-gutter-xl">
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[48px] text-light-primary">
              lock
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Masuk atau Daftar untuk Checkout
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                Demi keamanan pesanan dan sinkronisasi stok langsung, silakan
                masuk atau daftar akun kampus sebelum mengisi keranjang.
              </p>
            </div>
            <div className="w-full flex flex-col gap-gutter-sm pt-1">
              <Link
                href="/login?next=/keranjang"
                className="w-full py-gutter-sm px-gutter-lg rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Masuk ke Kopsika
              </Link>
              <Link
                href="/login?tab=register&next=/keranjang"
                className="w-full py-gutter-sm px-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-lg"
              >
                Daftar Akun Baru
              </Link>
            </div>
          </section>
        </main>
      </MobileShell>
    );
  }

  const { data: latestProducts } = await supabase
    .from("products")
    .select("id, sku, name, price, image_url, is_preorder, stock, is_active")
    .eq("is_active", true);

  return (
    <CartCheckoutClient
      latestProducts={(latestProducts as ReconcilableProduct[] | null) ?? []}
    />
  );
}
