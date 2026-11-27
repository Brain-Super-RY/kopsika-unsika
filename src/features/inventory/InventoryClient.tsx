"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from "@/lib/constants";
import { formatRupiah, getStockStatus } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  ProductFormModal,
  type ProductFormValues,
} from "./ProductFormModal";
import { StockAdjustModal } from "./StockAdjustModal";

const EMPTY_FORM: ProductFormValues = {
  sku: "SKU-NEW-001",
  name: "",
  category: "ATK",
  price: "25000",
  stock: "20",
  minStock: "10",
  isPreorder: false,
  preorderEstimate: "",
  description: "",
};

export function InventoryClient({
  initialProducts,
}: {
  initialProducts: Product[];
}) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"Semua" | ProductCategory>("Semua");

  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockInput, setStockInput] = useState("0");
  const [minStockInput, setMinStockInput] = useState("10");
  const [stockNote, setStockNote] = useState("Restock barang masuk");

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<ProductFormValues>(EMPTY_FORM);

  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const lowStockCount = useMemo(
    () =>
      products.filter(
        (p) => p.is_active && p.stock <= p.min_stock && !p.is_preorder
      ).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = category === "Semua" || p.category === category;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [products, search, category]);

  async function reloadProducts() {
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*")
      .order("stock", { ascending: true });
    if (data) setProducts(data as Product[]);
  }

  function openStockModal(p: Product) {
    setStockTarget(p);
    setStockInput(String(p.stock));
    setMinStockInput(String(p.min_stock));
    setStockNote("Restock / penyesuaian stok");
    setErrMsg(null);
  }

  function openAddModal() {
    setEditingId(null);
    setFormValues(EMPTY_FORM);
    setErrMsg(null);
    setProductModalOpen(true);
  }

  function openEditModal(p: Product) {
    setEditingId(p.id);
    setFormValues({
      sku: p.sku,
      name: p.name,
      category: p.category,
      price: String(p.price),
      stock: String(p.stock),
      minStock: String(p.min_stock),
      isPreorder: p.is_preorder,
      preorderEstimate: p.preorder_estimate ?? "",
      description: p.description,
    });
    setErrMsg(null);
    setProductModalOpen(true);
  }

  async function handleSaveStock(e: React.FormEvent) {
    e.preventDefault();
    if (!stockTarget) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const nextStock = Math.max(0, parseInt(stockInput, 10) || 0);
      const nextMinStock = Math.max(0, parseInt(minStockInput, 10) || 0);
      const delta = nextStock - stockTarget.stock;
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { error } = await supabase
        .from("products")
        .update({
          stock: nextStock,
          min_stock: nextMinStock,
          updated_at: new Date().toISOString(),
        })
        .eq("id", stockTarget.id);
      if (error) {
        setErrMsg(error.message);
        return;
      }

      if (delta !== 0) {
        await supabase.from("inventory_logs").insert({
          product_id: stockTarget.id,
          change_qty: delta,
          stock_after: nextStock,
          reason: delta > 0 ? "restock" : "adjustment",
          actor_id: user?.id ?? null,
          note: stockNote.trim() || "Penyesuaian stok admin",
        });
      }

      setMsg(
        `Stok ${stockTarget.name} diperbarui menjadi ${nextStock} (batas min ${nextMinStock}).`
      );
      setStockTarget(null);
      await reloadProducts();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(p: Product) {
    setBusy(true);
    setErrMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("products")
        .update({
          is_active: !p.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq("id", p.id);
      if (error) {
        setErrMsg(error.message);
        return;
      }
      setMsg(
        `${p.name} ${!p.is_active ? "diaktifkan kembali" : "dinonaktifkan"} di katalog.`
      );
      await reloadProducts();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    try {
      const supabase = createClient();
      const slug = formValues.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const payload = {
        sku: formValues.sku.trim().toUpperCase(),
        name: formValues.name.trim(),
        slug: editingId
          ? undefined
          : `${slug}-${Date.now().toString().slice(-4)}`,
        category: formValues.category,
        price: Math.max(0, parseInt(formValues.price, 10) || 0),
        stock: Math.max(0, parseInt(formValues.stock, 10) || 0),
        min_stock: Math.max(0, parseInt(formValues.minStock, 10) || 0),
        is_preorder: formValues.isPreorder,
        preorder_estimate: formValues.isPreorder
          ? formValues.preorderEstimate.trim() || "Estimasi 7 hari kerja"
          : null,
        description: formValues.description.trim(),
        image_url: editingId ? undefined : "/images/hero-banner.jpg",
        updated_at: new Date().toISOString(),
      };

      const { error } = editingId
        ? await supabase.from("products").update(payload).eq("id", editingId)
        : await supabase.from("products").insert(payload);

      if (error) {
        setErrMsg(error.message);
        return;
      }
      setMsg(
        editingId
          ? `Produk ${payload.name} berhasil diperbarui.`
          : `Produk ${payload.name} berhasil ditambahkan.`
      );
      setProductModalOpen(false);
      await reloadProducts();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Manajemen Inventaris
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Pantau ketersediaan stok barang toko, batas minimum, dan katalog
            aktif.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              const firstLow =
                products.find((p) => p.stock <= p.min_stock) || products[0];
              if (firstLow) openStockModal(firstLow);
            }}
            className="px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg"
          >
            Update Stok
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Tambah Produk</span>
          </button>
        </div>
      </header>

      {msg ? (
        <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
          {msg}
        </div>
      ) : null}

      <section className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <StatusBadge
            label={`${lowStockCount} Produk Stok Menipis`}
            tone={lowStockCount > 0 ? "error" : "success"}
            icon="warning"
          />
          {PRODUCT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-120 ${
                category === cat
                  ? "bg-light-primary text-light-on-primary"
                  : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama produk atau SKU..."
          className="w-full md:w-72 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-md"
        />
      </section>

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Produk
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Kategori
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Harga
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Stok Saat Ini
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Stok Minimum
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-lg py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.map((p) => {
                const st = getStockStatus(p);
                return (
                  <tr key={p.id} className={p.is_active ? "" : "opacity-60"}>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-title text-title-sm text-light-on-surface block">
                        {p.name}
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface-variant">
                        {p.sku}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant">
                      {p.category}
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right font-title text-title-sm tabular-nums">
                      {formatRupiah(p.price)}
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right font-mono text-mono-md tabular-nums">
                      {p.stock}
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {p.min_stock}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex items-center gap-1 flex-wrap">
                        <StatusBadge
                          label={st.label}
                          tone={
                            st.tone === "preorder"
                              ? "warning"
                              : st.tone === "tersedia"
                              ? "success"
                              : "error"
                          }
                        />
                        {!p.is_active ? (
                          <StatusBadge label="Nonaktif" tone="neutral" />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right">
                      <div className="inline-flex gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => openStockModal(p)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                        >
                          Stok
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="px-gutter-sm py-1 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:bg-gold-brand"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(p)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container-low"
                        >
                          {p.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <StockAdjustModal
        target={stockTarget}
        stockInput={stockInput}
        minStockInput={minStockInput}
        stockNote={stockNote}
        busy={busy}
        errMsg={errMsg}
        onStockInputChange={setStockInput}
        onMinStockInputChange={setMinStockInput}
        onStockNoteChange={setStockNote}
        onClose={() => setStockTarget(null)}
        onSubmit={handleSaveStock}
      />

      <ProductFormModal
        open={productModalOpen}
        editingId={editingId}
        values={formValues}
        busy={busy}
        errMsg={errMsg}
        onChange={(patch) => setFormValues((prev) => ({ ...prev, ...patch }))}
        onClose={() => setProductModalOpen(false)}
        onSubmit={handleSaveProduct}
      />
    </>
  );
}
