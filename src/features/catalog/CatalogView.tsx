"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from "@/lib/constants";
import { KopsikaLogo } from "@/components/ui/KopsikaLogo";
import { CartNavButton, MobileShell } from "@/components/layout/MobileShell";
import { useCart } from "@/features/cart/CartContext";
import { ProductCard } from "./ProductCard";

export function CatalogView({
  products,
  mode,
}: {
  products: Product[];
  mode: "beranda" | "katalog";
}) {
  const { addItem } = useCart();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"Semua" | ProductCategory>("Semua");
  const [addedId, setAddedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = category === "Semua" || p.category === category;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, search, category]);

  function handleAdd(p: Product) {
    addItem(
      {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        price: p.price,
        imageUrl: p.image_url,
        isPreorder: p.is_preorder,
        stock: p.stock,
      },
      1
    );
    setAddedId(p.id);
    setTimeout(() => {
      setAddedId((cur) => (cur === p.id ? null : cur));
    }, 1200);
  }

  return (
    <MobileShell activeTab={mode}>
      <header className="sticky top-0 z-20 bg-light-surface/95 backdrop-blur border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <KopsikaLogo />
            <div>
              <span className="font-title text-title-md text-light-on-surface block leading-tight">
                {mode === "beranda" ? "Kopsika UNSIKA" : "Katalog Produk"}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant block">
                Toko Kampus
              </span>
            </div>
          </div>

          <CartNavButton />
        </div>

        <div className="relative">
          <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari jaket almamater, ATK, atau tumbler..."
            aria-label="Cari produk"
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
          />
        </div>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {mode === "beranda" ? (
          <section className="rounded-md bg-light-surface-variant border border-light-outline-variant overflow-hidden flex items-center justify-between p-gutter-lg gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs flex-1">
              <span className="inline-flex self-start px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                Pre-Order Resmi
              </span>
              <h1 className="font-headline text-headline-sm text-light-on-surface leading-snug">
                Merchandise UNSIKA Angkatan 2026
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Pesan jaket &amp; totebag resmi lebih awal, hemat 15%
              </p>
            </div>
            <img
              src="/images/hero-banner.jpg"
              alt="Koleksi Merchandise Resmi UNSIKA Pre-Order"
              className="w-24 h-24 rounded-lg object-cover border border-light-outline-variant shrink-0 bg-light-surface-container-lowest"
            />
          </section>
        ) : null}

        <section
          aria-label="Kategori Produk"
          className="flex items-center gap-gutter-sm overflow-x-auto pb-1"
        >
          {PRODUCT_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-gutter-md py-gutter-xs rounded-full whitespace-nowrap font-label text-label-md transition-colors duration-120 ${
                  active
                    ? "bg-light-primary text-light-on-primary"
                    : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </section>

        <section className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-light-on-surface">
              {mode === "beranda" ? "Produk Terlaris" : "Semua Produk Kopsika"}
            </h2>
            {mode === "beranda" ? (
              <Link
                href="/katalog"
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Lihat Semua
              </Link>
            ) : (
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {filtered.length} produk
              </span>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center">
              <span className="material-symbols-outlined text-[36px] text-light-outline mb-2 block">
                inventory_2
              </span>
              <p className="font-title text-title-sm text-light-on-surface">
                Produk tidak ditemukan
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                Coba kata kunci lain atau pilih kategori Semua.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-gutter-md">
              {filtered.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  justAdded={addedId === p.id}
                  onAdd={handleAdd}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </MobileShell>
  );
}
