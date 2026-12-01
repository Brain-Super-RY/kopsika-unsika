"use client";

/**
 * Panel Admin Inventaris (`/admin/inventaris`) untuk CRUD produk, unggah foto ke
 * Supabase Storage, penyesuaian stok dengan optimistic locking, dan log audit stok.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from "@/lib/constants";
import { formatRupiah, getStockStatus, isSafeImageUrl } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  InventoryLogsTable,
  type InventoryLogReason,
  type InventoryLogRow,
} from "./InventoryLogsTable";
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
  imageUrl: "",
};

export function InventoryClient({
  initialProducts,
  initialLogs,
}: {
  initialProducts: Product[];
  initialLogs: InventoryLogRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"products" | "logs">("products");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [logs, setLogs] = useState<InventoryLogRow[]>(initialLogs);
  const [realtimeReady, setRealtimeReady] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"Semua" | ProductCategory>("Semua");

  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockInput, setStockInput] = useState("0");
  const [minStockInput, setMinStockInput] = useState("10");
  const [stockNote, setStockNote] = useState("Restock barang masuk");

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<ProductFormValues>(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);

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

  const reloadProducts = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*")
      .order("stock", { ascending: true });
    if (data) setProducts(data as Product[]);
  }, []);

  const reloadLogs = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("inventory_logs")
      .select(
        "id, product_id, change_qty, stock_after, reason, note, created_at, products:product_id(name, sku), profiles:actor_id(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(80);
    if (!data) return;
    setLogs(
      data.map((r: Record<string, unknown>) => {
        const prod = r.products as { name?: string; sku?: string } | null;
        const actor = r.profiles as { full_name?: string } | null;
        return {
          id: String(r.id),
          product_id: String(r.product_id),
          product_name: prod?.name || "Produk Terhapus",
          product_sku: prod?.sku || "-",
          change_qty: Number(r.change_qty),
          stock_after: Number(r.stock_after),
          reason: r.reason as InventoryLogReason,
          actor_name: actor?.full_name || "Sistem",
          note: (r.note as string | null) ?? null,
          created_at: String(r.created_at),
        };
      })
    );
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("kopsika-inventory-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setProducts((prev) => prev.filter((p) => p.id !== deletedId));
            }
            return;
          }
          const updated = payload.new as Product | null;
          if (!updated?.id) return;
          setProducts((prev) => {
            const exists = prev.some((p) => p.id === updated.id);
            const next = exists
              ? prev.map((p) => (p.id === updated.id ? updated : p))
              : [...prev, updated];
            return [...next].sort((a, b) => a.stock - b.stock);
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "inventory_logs" },
        () => {
          void reloadLogs();
        }
      )
      .subscribe((status) => {
        setRealtimeReady(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [reloadLogs]);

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
      imageUrl: p.image_url ?? "",
    });
    setErrMsg(null);
    setProductModalOpen(true);
  }

  async function handleUploadImage(file: File) {
    setUploading(true);
    setErrMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/products/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json?.url) {
        setErrMsg(json?.error || "Gagal mengunggah foto produk.");
        return;
      }
      setFormValues((prev) => ({ ...prev, imageUrl: json.url }));
    } catch {
      setErrMsg("Gangguan jaringan saat mengunggah foto.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveStock(e: React.FormEvent) {
    e.preventDefault();
    if (!stockTarget || busy) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const nextStock = Math.max(0, parseInt(stockInput, 10) || 0);
      const nextMinStock = Math.max(0, parseInt(minStockInput, 10) || 0);

      const res = await fetch("/api/admin/inventory/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: stockTarget.id,
          new_stock: nextStock,
          new_min_stock: nextMinStock,
          expected_stock: stockTarget.stock,
          note: stockNote.trim() || "Penyesuaian stok admin",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrMsg(json?.error || "Gagal memperbarui stok produk.");
        if (res.status === 409) {
          await Promise.all([reloadProducts(), reloadLogs()]);
          router.refresh();
        }
        return;
      }

      setMsg(
        `Stok ${stockTarget.name} diperbarui menjadi ${nextStock} (batas min ${nextMinStock}).`
      );
      setStockTarget(null);
      await Promise.all([reloadProducts(), reloadLogs()]);
      router.refresh();
    } catch {
      setErrMsg("Gangguan jaringan saat memperbarui stok.");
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
    if (!isSafeImageUrl(formValues.imageUrl)) {
      setErrMsg("URL foto tidak valid. Gunakan /images/... atau https://...");
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const supabase = createClient();
      const slug = formValues.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const cleanImage = formValues.imageUrl.trim();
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
        image_url: cleanImage || (editingId ? undefined : "/images/hero-banner.jpg"),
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
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              Manajemen Inventaris
            </h1>
            {realtimeReady ? (
              <StatusBadge label="Real-Time Aktif" tone="success" icon="sync" />
            ) : null}
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Pantau ketersediaan stok, riwayat mutasi masuk-keluar, dan katalog
            aktif secara real-time.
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

      <div
        role="tablist"
        aria-label="Tampilan Inventaris"
        className="inline-flex self-start gap-gutter-xs p-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "products"}
          onClick={() => setTab("products")}
          className={`px-gutter-md py-gutter-xs rounded-lg font-label text-label-md transition-colors duration-120 ${
            tab === "products"
              ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
              : "text-light-on-surface-variant hover:text-light-on-surface"
          }`}
        >
          Daftar Produk ({products.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "logs"}
          onClick={() => setTab("logs")}
          className={`px-gutter-md py-gutter-xs rounded-lg font-label text-label-md transition-colors duration-120 ${
            tab === "logs"
              ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
              : "text-light-on-surface-variant hover:text-light-on-surface"
          }`}
        >
          Riwayat Mutasi Stok ({logs.length})
        </button>
      </div>

      {msg ? (
        <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
          {msg}
        </div>
      ) : null}

      {tab === "products" ? (
        <>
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
                          <div className="flex items-center gap-gutter-sm">
                            <img
                              src={p.image_url || "/images/hero-banner.jpg"}
                              alt={p.name}
                              className="w-10 h-10 rounded object-cover border border-light-outline-variant bg-light-surface-container-low shrink-0"
                            />
                            <div>
                              <span className="font-title text-title-sm text-light-on-surface block">
                                {p.name}
                              </span>
                              <span className="font-mono text-mono-md text-light-on-surface-variant">
                                {p.sku}
                              </span>
                            </div>
                          </div>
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
        </>
      ) : (
        <InventoryLogsTable logs={logs} />
      )}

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
        uploading={uploading}
        errMsg={errMsg}
        onChange={(patch) => setFormValues((prev) => ({ ...prev, ...patch }))}
        onUploadImage={handleUploadImage}
        onClose={() => setProductModalOpen(false)}
        onSubmit={handleSaveProduct}
      />
    </>
  );
}
