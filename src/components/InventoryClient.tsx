"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  formatRupiah,
  getStockStatus,
  type Product,
  type ProductCategory,
} from "@/lib/kopsika";
import { AdminShell } from "./AdminShell";
import { StatusBadge } from "./StatusBadge";

export function InventoryClient({
  initialProducts,
  adminName,
}: {
  initialProducts: Product[];
  adminName: string;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"Semua" | ProductCategory>("Semua");

  // Stock Modal
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockInput, setStockInput] = useState("0");
  const [minStockInput, setMinStockInput] = useState("10");
  const [stockNote, setStockNote] = useState("Restock barang masuk");

  // Add / Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formSku, setFormSku] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<ProductCategory>("ATK");
  const [formPrice, setFormPrice] = useState("25000");
  const [formStock, setFormStock] = useState("20");
  const [formMinStock, setFormMinStock] = useState("10");
  const [formPreorder, setFormPreorder] = useState(false);
  const [formEstimate, setFormEstimate] = useState("");
  const [formDesc, setFormDesc] = useState("");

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
    setFormSku("SKU-NEW-001");
    setFormName("");
    setFormCategory("ATK");
    setFormPrice("25000");
    setFormStock("20");
    setFormMinStock("10");
    setFormPreorder(false);
    setFormEstimate("");
    setFormDesc("");
    setErrMsg(null);
    setProductModalOpen(true);
  }

  function openEditModal(p: Product) {
    setEditingId(p.id);
    setFormSku(p.sku);
    setFormName(p.name);
    setFormCategory(p.category);
    setFormPrice(String(p.price));
    setFormStock(String(p.stock));
    setFormMinStock(String(p.min_stock));
    setFormPreorder(p.is_preorder);
    setFormEstimate(p.preorder_estimate ?? "");
    setFormDesc(p.description);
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
      const slug = formName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const payload = {
        sku: formSku.trim().toUpperCase(),
        name: formName.trim(),
        slug: editingId
          ? undefined
          : `${slug}-${Date.now().toString().slice(-4)}`,
        category: formCategory,
        price: Math.max(0, parseInt(formPrice, 10) || 0),
        stock: Math.max(0, parseInt(formStock, 10) || 0),
        min_stock: Math.max(0, parseInt(formMinStock, 10) || 0),
        is_preorder: formPreorder,
        preorder_estimate: formPreorder
          ? formEstimate.trim() || "Estimasi 7 hari kerja"
          : null,
        description: formDesc.trim(),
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
    <AdminShell activeNav="inventaris" adminName={adminName}>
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
          {(["Semua", "ATK", "Merchandise", "Kebutuhan Kuliah"] as const).map(
            (cat) => (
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
            )
          )}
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

      {stockTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
        >
          <form
            onSubmit={handleSaveStock}
            className="w-full max-w-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Update Stok Produk
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {stockTarget.name} ({stockTarget.sku})
            </p>
            {errMsg ? (
              <p className="text-body-sm text-light-error">{errMsg}</p>
            ) : null}
            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Stok Baru</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={stockInput}
                  onChange={(e) => setStockInput(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Stok Minimum</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={minStockInput}
                  onChange={(e) => setMinStockInput(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Catatan Mutasi</span>
              <input
                type="text"
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <div className="flex justify-end gap-gutter-sm pt-2">
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="px-gutter-md py-gutter-xs rounded-lg border border-light-outline-variant font-label text-label-md"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-gutter-lg py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
              >
                {busy ? "Menyimpan..." : "Simpan Stok"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {productModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md max-h-[90vh] overflow-y-auto"
          >
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              {editingId ? "Edit Produk" : "Tambah Produk Baru"}
            </h2>
            {errMsg ? (
              <p className="text-body-sm text-light-error">{errMsg}</p>
            ) : null}

            <div className="grid grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">SKU</span>
                <input
                  type="text"
                  required
                  value={formSku}
                  onChange={(e) => setFormSku(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Kategori</span>
                <select
                  value={formCategory}
                  onChange={(e) =>
                    setFormCategory(e.target.value as ProductCategory)
                  }
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
                >
                  <option value="ATK">ATK</option>
                  <option value="Merchandise">Merchandise</option>
                  <option value="Kebutuhan Kuliah">Kebutuhan Kuliah</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Nama Produk</span>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>

            <div className="grid grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Harga (Rp)</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Stok Awal</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Stok Min</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={formMinStock}
                  onChange={(e) => setFormMinStock(e.target.value)}
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md"
                />
              </label>
            </div>

            <label className="flex items-center gap-gutter-sm">
              <input
                type="checkbox"
                checked={formPreorder}
                onChange={(e) => setFormPreorder(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary"
              />
              <span className="font-label text-label-md">
                Aktifkan Mode Pre-Order
              </span>
            </label>

            {formPreorder ? (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">
                  Estimasi Pre-Order
                </span>
                <input
                  type="text"
                  value={formEstimate}
                  onChange={(e) => setFormEstimate(e.target.value)}
                  placeholder="Estimasi 7 hari kerja"
                  className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
                />
              </label>
            ) : null}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Deskripsi</span>
              <textarea
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>

            <div className="flex justify-end gap-gutter-sm pt-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="px-gutter-md py-gutter-xs rounded-lg border border-light-outline-variant font-label text-label-md"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-gutter-lg py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
              >
                {busy ? "Menyimpan..." : "Simpan Produk"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminShell>
  );
}
