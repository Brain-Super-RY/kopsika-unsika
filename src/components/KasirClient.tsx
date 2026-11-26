"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  calculatePoints,
  formatRupiah,
  formatShortDate,
  ORDER_STATUS_META,
  type OrderStatus,
  type Product,
} from "@/lib/kopsika";
import { KasirShell } from "./KasirShell";
import { StatusBadge } from "./StatusBadge";

interface PosLineItem {
  product: Product;
  quantity: number;
}

export interface PreorderQueueItem {
  id: string;
  order_code: string;
  status: OrderStatus;
  payment_method: string;
  total_amount: number;
  pickup_note: string | null;
  created_at: string;
  customer_name: string;
  customer_code: string | null;
  items: Array<{
    id: string;
    product_name: string;
    quantity: number;
    variant_label: string | null;
    is_preorder: boolean;
  }>;
}

interface ReceiptData {
  order_code: string;
  created_at: string;
  payment_method: string;
  total_amount: number;
  points_earned: number;
  member_name: string | null;
  member_code: string | null;
  items: Array<{
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
}

const POS_DRAFT_KEY = "kopsika_pos_draft_v1";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function KasirClient({
  initialProducts,
  initialPreorders,
  cashierName,
  role,
}: {
  initialProducts: Product[];
  initialPreorders: PreorderQueueItem[];
  cashierName: string;
  role: string;
}) {
  const router = useRouter();
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  const [tab, setTab] = useState<"pos" | "preorder">("pos");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [preorders, setPreorders] =
    useState<PreorderQueueItem[]>(initialPreorders);

  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<PosLineItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"Tunai" | "QRIS">("Tunai");

  const [memberInput, setMemberInput] = useState("");
  const [foundMember, setFoundMember] = useState<{
    id: string;
    full_name: string;
    member_code: string;
  } | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<ReceiptData | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);

  // Restore local POS draft on mount without cascading sync renders
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(POS_DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            cart?: Array<{ productId: string; quantity: number }>;
            memberInput?: string;
            paymentMethod?: "Tunai" | "QRIS";
          };
          if (Array.isArray(parsed.cart) && parsed.cart.length > 0) {
            const restored: PosLineItem[] = [];
            for (const entry of parsed.cart) {
              const p = initialProducts.find((x) => x.id === entry.productId);
              if (p) {
                restored.push({
                  product: p,
                  quantity: Math.max(1, entry.quantity || 1),
                });
              }
            }
            if (restored.length > 0) setCart(restored);
          }
          if (parsed.memberInput) setMemberInput(parsed.memberInput);
          if (parsed.paymentMethod === "QRIS" || parsed.paymentMethod === "Tunai") {
            setPaymentMethod(parsed.paymentMethod);
          }
        }
      } catch {
        // Ignore storage read error
      } finally {
        setDraftRestored(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [initialProducts]);

  // Persist local POS draft so network outage never loses scanned items
  useEffect(() => {
    if (!draftRestored) return;
    try {
      if (cart.length === 0 && !memberInput) {
        window.localStorage.removeItem(POS_DRAFT_KEY);
        return;
      }
      window.localStorage.setItem(
        POS_DRAFT_KEY,
        JSON.stringify({
          cart: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
          memberInput,
          paymentMethod,
        })
      );
    } catch {
      // Ignore storage write error
    }
  }, [cart, memberInput, paymentMethod, draftRestored]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, searchQuery]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= p.min_stock),
    [products]
  );

  const totalQty = useMemo(
    () => cart.reduce((s, c) => s + c.quantity, 0),
    [cart]
  );
  const totalAmount = useMemo(
    () => cart.reduce((s, c) => s + c.product.price * c.quantity, 0),
    [cart]
  );
  const estPoints = foundMember ? calculatePoints(totalAmount) : 0;

  function addProductToPos(p: Product) {
    setErrMsg(null);
    if (!p.is_preorder && p.stock <= 0) {
      setErrMsg(`Stok ${p.name} sedang habis.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        const maxQty = p.is_preorder ? 99 : p.stock;
        next[idx] = {
          ...next[idx],
          quantity: Math.min(maxQty, next[idx].quantity + 1),
        };
        return next;
      }
      return [...prev, { product: p, quantity: 1 }];
    });
  }

  function handleBarcodeEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactSku = products.find((p) => p.sku.toLowerCase() === q);
    const target = exactSku || (searchMatches.length === 1 ? searchMatches[0] : null);
    if (target) {
      addProductToPos(target);
      setSearchQuery("");
    }
  }

  function updateLineQty(productId: string, qty: number) {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => {
        if (i.product.id !== productId) return i;
        const maxQty = i.product.is_preorder
          ? 99
          : Math.max(1, i.product.stock);
        return { ...i, quantity: Math.min(maxQty, qty) };
      })
    );
  }

  async function handleLookupMember() {
    setMemberError(null);
    const q = memberInput.trim();
    if (!q) {
      setFoundMember(null);
      return;
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, member_code")
      .eq("is_active", true)
      .or(`member_code.ilike.${q},nim.eq.${q}`)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      setFoundMember(null);
      setMemberError("Anggota tidak ditemukan untuk NIM / ID tersebut.");
      return;
    }
    setFoundMember(data);
  }

  async function refreshData() {
    const supabase = createClient();
    await supabase.rpc("expire_unpaid_orders");
    const [{ data: prods }, { data: ords }] = await Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("orders")
        .select(
          "id, order_code, status, payment_method, total_amount, pickup_note, created_at, profiles:user_id(full_name, member_code), order_items(id, product_name, quantity, variant_label, is_preorder)"
        )
        .eq("channel", "online")
        .in("status", [
          "menunggu_pembayaran",
          "dibayar",
          "diproses",
          "siap_diambil",
        ])
        .order("created_at", { ascending: false }),
    ]);

    if (prods) setProducts(prods as Product[]);
    if (ords) {
      const mapped: PreorderQueueItem[] = ords.map(
        (o: Record<string, unknown>) => {
          const prof = o.profiles as
            | { full_name?: string; member_code?: string }
            | null;
          return {
            id: String(o.id),
            order_code: String(o.order_code),
            status: o.status as OrderStatus,
            payment_method: String(o.payment_method),
            total_amount: Number(o.total_amount),
            pickup_note: (o.pickup_note as string | null) ?? null,
            created_at: String(o.created_at),
            customer_name: prof?.full_name || "Pelanggan Kampus",
            customer_code: prof?.member_code || null,
            items: (o.order_items as PreorderQueueItem["items"]) || [],
          };
        }
      );
      setPreorders(mapped);
    }
  }

  async function handleCompletePos() {
    if (cart.length === 0) return;
    setErrMsg(null);
    setStatusMsg(null);
    if (!navigator.onLine) {
      setErrMsg(
        "Koneksi terputus. Draf barang tetap tersimpan lokal—silakan coba lagi saat jaringan kembali."
      );
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const payloadItems = cart.map((c) => ({
        product_id: c.product.id,
        quantity: c.quantity,
      }));
      const { data, error } = await supabase.rpc("create_pos_order", {
        p_items: payloadItems,
        p_payment_method: paymentMethod,
        p_member_lookup: foundMember?.member_code ?? null,
      });
      if (error || !data?.order_code) {
        setErrMsg(
          error?.message ||
            "Gagal menyelesaikan transaksi POS. Draf barang masih tersimpan—silakan ulangi."
        );
        return;
      }

      setLastReceipt({
        order_code: data.order_code,
        created_at: new Date().toISOString(),
        payment_method: paymentMethod,
        total_amount: data.total_amount,
        points_earned: data.points_earned ?? 0,
        member_name: data.member_name ?? null,
        member_code: data.member_code ?? null,
        items: cart.map((c) => ({
          name: c.product.name,
          quantity: c.quantity,
          unit_price: c.product.price,
          subtotal: c.product.price * c.quantity,
        })),
      });
      setStatusMsg(
        `Transaksi #${data.order_code} berhasil disimpan (${formatRupiah(
          data.total_amount
        )}).`
      );
      setCart([]);
      setFoundMember(null);
      setMemberInput("");
      try {
        window.localStorage.removeItem(POS_DRAFT_KEY);
      } catch {
        // Ignore
      }
      await refreshData();
      router.refresh();
    } catch {
      setErrMsg(
        "Gangguan jaringan saat mengirim transaksi. Draf barang Anda aman tersimpan lokal."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvanceOrder(orderId: string, nextStatus: OrderStatus) {
    setErrMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("advance_order_status", {
        p_order_id: orderId,
        p_new_status: nextStatus,
      });
      if (error) {
        setErrMsg(error.message);
        return;
      }
      setStatusMsg(
        `Status pesanan berhasil diperbarui ke ${ORDER_STATUS_META[nextStatus].label}.`
      );
      await refreshData();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <KasirShell
      activeTab={tab}
      onTabChange={setTab}
      preorderCount={preorders.length}
      cashierName={cashierName}
      role={role}
    >
      <div className="mb-gutter-md flex items-center justify-between gap-2 no-print">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Tekan <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">Enter</kbd> setelah pindai barcode/SKU untuk menambah item otomatis.
        </span>
        <StatusBadge
          label={isOnline ? "Koneksi Online" : "Offline — Draf Tersimpan Lokal"}
          tone={isOnline ? "success" : "warning"}
          icon={isOnline ? "wifi" : "wifi_off"}
        />
      </div>

      {errMsg ? (
        <div
          role="alert"
          className="mb-gutter-md rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm no-print"
        >
          {errMsg}
        </div>
      ) : null}

      {statusMsg ? (
        <div className="mb-gutter-md rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm no-print">
          {statusMsg}
        </div>
      ) : null}

      {tab === "pos" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl no-print">
          <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-col sm:flex-row gap-gutter-sm">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    qr_code_scanner
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    placeholder="Pindai barcode / ketik SKU lalu Enter (mis. SKU-ATK-001)..."
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                {searchMatches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!p.is_preorder && p.stock <= 0}
                    onClick={() => addProductToPos(p)}
                    className="rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-secondary-container/60 disabled:opacity-50 p-gutter-sm text-left transition-colors duration-120 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[11px] text-light-on-surface-variant">
                        {p.sku}
                      </span>
                      <span className="font-label text-[11px] text-light-on-surface-variant tabular-nums">
                        Stok: {p.stock}
                      </span>
                    </div>
                    <span className="font-title text-title-sm text-light-on-surface line-clamp-1">
                      {p.name}
                    </span>
                    <span className="font-title text-title-sm text-light-primary tabular-nums">
                      {formatRupiah(p.price)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
              <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Daftar Barang Dipindai
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {cart.length} jenis barang
                </span>
              </div>
              {cart.length === 0 ? (
                <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                  Pilih produk di atas atau pindai SKU untuk mulai transaksi kasir.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          Nama Barang
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                          Qty
                        </th>
                        <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                          Harga
                        </th>
                        <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                          Subtotal
                        </th>
                        <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                          Hapus
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {cart.map((line) => (
                        <tr key={line.product.id}>
                          <td className="px-gutter-lg py-gutter-md">
                            <span className="font-title text-title-sm text-light-on-surface block">
                              {line.product.name}
                            </span>
                            <span className="font-mono text-[12px] text-light-on-surface-variant">
                              {line.product.sku}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="inline-flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  updateLineQty(
                                    line.product.id,
                                    line.quantity - 1
                                  )
                                }
                                className="w-7 h-7 rounded border border-light-outline-variant flex items-center justify-center"
                              >
                                -
                              </button>
                              <span className="font-mono text-mono-md w-6 text-center tabular-nums">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateLineQty(
                                    line.product.id,
                                    line.quantity + 1
                                  )
                                }
                                className="w-7 h-7 rounded border border-light-outline-variant flex items-center justify-center"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md text-right font-body text-body-md tabular-nums">
                            {formatRupiah(line.product.price)}
                          </td>
                          <td className="px-gutter-md py-gutter-md text-right font-title text-title-sm text-light-primary tabular-nums">
                            {formatRupiah(line.product.price * line.quantity)}
                          </td>
                          <td className="px-gutter-md py-gutter-md text-right">
                            <button
                              type="button"
                              onClick={() => updateLineQty(line.product.id, 0)}
                              aria-label={`Hapus ${line.product.name}`}
                              className="text-light-on-surface-variant hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                delete
                              </span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Pantauan Stok Real-Time (Stok Menipis)
                </h2>
                <span className="font-label text-label-sm text-light-error tabular-nums">
                  {lowStockProducts.length} item perlu restock
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                {lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-title-sm text-light-on-surface truncate">
                        {p.name}
                      </p>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        Sisa {p.stock} unit
                      </span>
                    </div>
                    <StatusBadge label="Menipis" tone="error" />
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface">
                Cari Anggota Koperasi (NIM / ID)
              </h2>
              <div className="flex gap-gutter-xs">
                <input
                  type="text"
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder="ANG-UNSIKA-0412 atau NIM"
                  className="flex-1 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-md text-light-on-surface"
                />
                <button
                  type="button"
                  onClick={handleLookupMember}
                  className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand font-label text-label-md"
                >
                  Cek
                </button>
              </div>

              {foundMember ? (
                <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center justify-between">
                  <span className="font-label text-label-sm">
                    Anggota ditemukan: {foundMember.full_name} (+{estPoints}{" "}
                    Poin)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFoundMember(null);
                      setMemberInput("");
                    }}
                    className="text-xs underline"
                  >
                    Reset
                  </button>
                </div>
              ) : memberError ? (
                <p className="font-body text-body-sm text-light-error">
                  {memberError}
                </p>
              ) : null}

              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                <div className="flex justify-between text-body-md text-light-on-surface-variant">
                  <span>Total Item</span>
                  <span className="tabular-nums">{totalQty} pcs</span>
                </div>
                <div className="flex justify-between text-body-md text-light-on-surface-variant">
                  <span>Subtotal</span>
                  <span className="tabular-nums">
                    {formatRupiah(totalAmount)}
                  </span>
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
                      onClick={() => setPaymentMethod(m)}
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
                disabled={busy || cart.length === 0}
                onClick={handleCompletePos}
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
                  <span className="material-symbols-outlined text-[18px]">
                    print
                  </span>
                  <span>Cetak Struk (#{lastReceipt.order_code})</span>
                </button>
              ) : null}
            </section>
          </div>
        </div>
      ) : (
        <section className="flex flex-col gap-gutter-lg no-print">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                Daftar Pesanan Pre-Order Siap Diproses
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Kelola konfirmasi pembayaran dan serah terima pesanan toko daring.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshData}
              className="px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
            >
              Muat Ulang
            </button>
          </div>

          {preorders.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
              Semua pesanan toko daring telah selesai diproses.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {preorders.map((po) => {
                const meta = ORDER_STATUS_META[po.status];
                return (
                  <article
                    key={po.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-mono-md text-light-primary block">
                            #{po.order_code}
                          </span>
                          <h2 className="font-title text-title-md text-light-on-surface">
                            {po.customer_name}
                          </h2>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {po.customer_code ? `${po.customer_code} • ` : ""}
                            {formatShortDate(po.created_at)} • {po.payment_method}
                          </span>
                        </div>
                        <StatusBadge
                          label={meta.label}
                          tone={
                            meta.tone === "gold"
                              ? "gold"
                              : meta.tone === "success"
                              ? "success"
                              : meta.tone === "error"
                              ? "error"
                              : "warning"
                          }
                        />
                      </div>

                      <ul className="rounded-lg bg-light-surface-container-low p-gutter-sm flex flex-col gap-1 text-body-sm">
                        {po.items.map((it) => (
                          <li key={it.id} className="flex justify-between">
                            <span>
                              {it.product_name}
                              {it.variant_label ? ` (${it.variant_label})` : ""}
                            </span>
                            <span className="font-mono tabular-nums">
                              x{it.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {po.pickup_note ? (
                        <p className="font-body text-body-sm text-light-on-surface-variant italic">
                          Catatan: &ldquo;{po.pickup_note}&rdquo;
                        </p>
                      ) : null}
                    </div>

                    <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm flex-wrap">
                      <span className="font-title text-title-md text-light-primary tabular-nums">
                        {formatRupiah(po.total_amount)}
                      </span>
                      <div className="flex gap-gutter-xs flex-wrap">
                        {po.status === "menunggu_pembayaran" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceOrder(po.id, "dibayar")}
                            className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm"
                          >
                            Konfirmasi Bayar
                          </button>
                        ) : null}
                        {po.status === "dibayar" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceOrder(po.id, "diproses")}
                            className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                          >
                            Proses Pesanan
                          </button>
                        ) : null}
                        {po.status === "diproses" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAdvanceOrder(po.id, "siap_diambil")
                            }
                            className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm"
                          >
                            Siap Diambil
                          </button>
                        ) : null}
                        {po.status === "siap_diambil" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceOrder(po.id, "selesai")}
                            className="px-gutter-md py-gutter-xs rounded-lg bg-success text-on-success font-label text-label-sm"
                          >
                            Selesaikan Serah Terima
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAdvanceOrder(po.id, "dibatalkan")}
                          className="px-gutter-sm py-gutter-xs rounded-lg border border-light-outline-variant text-light-error font-label text-label-sm"
                        >
                          Batalkan
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {lastReceipt ? (
        <div className="hidden print-only max-w-xs mx-auto p-4 font-mono text-xs text-light-on-surface">
          <div className="text-center border-b border-dashed border-light-outline pb-2 mb-2">
            <p className="font-bold text-sm">KOPSIKA UNSIKA</p>
            <p>Gerai Gedung Rektorat Karawang</p>
            <p>Struk #{lastReceipt.order_code}</p>
          </div>
          <div className="border-b border-dashed border-light-outline pb-2 mb-2 flex flex-col gap-1">
            {lastReceipt.items.map((it, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {it.name} x{it.quantity}
                </span>
                <span>{formatRupiah(it.subtotal)}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between font-bold">
            <span>TOTAL ({lastReceipt.payment_method})</span>
            <span>{formatRupiah(lastReceipt.total_amount)}</span>
          </div>
          {lastReceipt.member_name ? (
            <p className="mt-2">
              Anggota: {lastReceipt.member_name} (+{lastReceipt.points_earned}{" "}
              Poin)
            </p>
          ) : null}
          <p className="text-center mt-4">Terima kasih telah berbelanja!</p>
        </div>
      ) : null}
    </KasirShell>
  );
}
