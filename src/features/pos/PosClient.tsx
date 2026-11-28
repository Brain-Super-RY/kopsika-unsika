"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ORDER_STATUS_META,
  type OrderStatus,
  type Product,
} from "@/lib/constants";
import { calculatePoints, formatRupiah } from "@/lib/utils";
import { KasirShell } from "@/components/layout/KasirShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PosCartTable } from "./PosCartTable";
import { PosCheckoutPanel } from "./PosCheckoutPanel";
import { PosLowStockPanel } from "./PosLowStockPanel";
import { PosProductPicker } from "./PosProductPicker";
import { PosReceipt } from "./PosReceipt";
import { PreorderQueue } from "./PreorderQueue";
import type {
  FoundMember,
  PosLineItem,
  PreorderQueueItem,
  ReceiptData,
} from "./types";

const POS_DRAFT_KEY = "kopsika_pos_draft_v1";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function PosClient({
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
  const [foundMember, setFoundMember] = useState<FoundMember | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<ReceiptData | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [realtimeReady, setRealtimeReady] = useState(false);
  const busyRef = useRef(false);
  const posIdemRef = useRef<{ sig: string; key: string } | null>(null);

  const posSignature = useMemo(
    () =>
      JSON.stringify({
        cart: cart.map((c) => [c.product.id, c.quantity]),
        paymentMethod,
        memberCode: foundMember?.member_code ?? "",
      }),
    [cart, paymentMethod, foundMember]
  );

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
          if (
            parsed.paymentMethod === "QRIS" ||
            parsed.paymentMethod === "Tunai"
          ) {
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
    const target =
      exactSku || (searchMatches.length === 1 ? searchMatches[0] : null);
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
    try {
      const res = await fetch(`/api/pos/members?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (!res.ok || !json?.member) {
        setFoundMember(null);
        setMemberError(
          json?.error || "Anggota tidak ditemukan untuk NIM / ID tersebut."
        );
        return;
      }
      setFoundMember(json.member);
    } catch {
      setFoundMember(null);
      setMemberError("Gagal memeriksa data anggota.");
    }
  }

  const refreshPreorders = useCallback(async () => {
    const supabase = createClient();
    const { data: ords } = await supabase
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
      .order("created_at", { ascending: false });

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
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("kopsika-pos-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setProducts((prev) => prev.filter((p) => p.id !== deletedId));
              setCart((prev) => prev.filter((c) => c.product.id !== deletedId));
            }
            return;
          }
          const updated = payload.new as Product | null;
          if (!updated?.id) return;
          setProducts((prev) => {
            if (!updated.is_active) {
              return prev.filter((p) => p.id !== updated.id);
            }
            const exists = prev.some((p) => p.id === updated.id);
            const next = exists
              ? prev.map((p) => (p.id === updated.id ? updated : p))
              : [...prev, updated];
            return [...next].sort((a, b) => a.name.localeCompare(b.name));
          });
          setCart((prev) =>
            prev.map((line) => {
              if (line.product.id !== updated.id) return line;
              const maxAllowed = updated.is_preorder ? 99 : updated.stock;
              return {
                product: updated,
                quantity:
                  maxAllowed > 0
                    ? Math.min(line.quantity, maxAllowed)
                    : line.quantity,
              };
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          void refreshPreorders();
        }
      )
      .subscribe((status) => {
        setRealtimeReady(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshPreorders]);

  async function refreshData() {
    const supabase = createClient();
    await supabase.rpc("expire_unpaid_orders");
    const [{ data: prods }] = await Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      refreshPreorders(),
    ]);

    if (prods) setProducts(prods as Product[]);
  }

  async function handleCompletePos() {
    if (cart.length === 0 || busyRef.current) return;
    setErrMsg(null);
    setStatusMsg(null);
    if (!navigator.onLine) {
      setErrMsg(
        "Koneksi terputus. Draf barang tetap tersimpan lokal—silakan coba lagi saat jaringan kembali."
      );
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      if (!posIdemRef.current || posIdemRef.current.sig !== posSignature) {
        const gen =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        posIdemRef.current = { sig: posSignature, key: gen };
      }

      const res = await fetch("/api/pos/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantity: c.quantity,
          })),
          payment_method: paymentMethod,
          member_lookup: foundMember?.member_code ?? null,
          idempotency_key: posIdemRef.current.key,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.order_code) {
        if (res.status === 409 || res.status === 400) {
          posIdemRef.current = null;
        }
        setErrMsg(
          data?.error ||
            "Gagal menyelesaikan transaksi POS. Draf barang masih tersimpan—silakan ulangi."
        );
        return;
      }

      posIdemRef.current = null;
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
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleAdvanceOrder(orderId: string, nextStatus: OrderStatus) {
    if (busyRef.current) return;
    setErrMsg(null);
    setStatusMsg(null);
    busyRef.current = true;
    setBusy(true);
    try {
      const res = await fetch(`/api/pos/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setErrMsg(json?.error || "Gagal memperbarui status pesanan.");
        return;
      }
      setStatusMsg(
        `Status pesanan berhasil diperbarui ke ${ORDER_STATUS_META[nextStatus].label}.`
      );
      await refreshData();
      router.refresh();
    } catch {
      setErrMsg("Gangguan jaringan saat memperbarui status pesanan.");
    } finally {
      busyRef.current = false;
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
          Tekan{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">
            Enter
          </kbd>{" "}
          setelah pindai barcode/SKU untuk menambah item otomatis.
        </span>
        <StatusBadge
          label={
            !isOnline
              ? "Offline — Draf Tersimpan Lokal"
              : realtimeReady
              ? "Online • Real-Time"
              : "Koneksi Online"
          }
          tone={isOnline ? "success" : "warning"}
          icon={isOnline ? (realtimeReady ? "sync" : "wifi") : "wifi_off"}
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
            <PosProductPicker
              searchQuery={searchQuery}
              matches={searchMatches}
              onSearchChange={setSearchQuery}
              onBarcodeEnter={handleBarcodeEnter}
              onAddProduct={addProductToPos}
            />
            <PosCartTable cart={cart} onUpdateQty={updateLineQty} />
            <PosLowStockPanel products={lowStockProducts} />
          </div>

          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            <PosCheckoutPanel
              memberInput={memberInput}
              foundMember={foundMember}
              memberError={memberError}
              estPoints={estPoints}
              totalQty={totalQty}
              totalAmount={totalAmount}
              paymentMethod={paymentMethod}
              cartEmpty={cart.length === 0}
              busy={busy}
              lastReceipt={lastReceipt}
              onMemberInputChange={setMemberInput}
              onLookupMember={handleLookupMember}
              onResetMember={() => {
                setFoundMember(null);
                setMemberInput("");
              }}
              onPaymentMethodChange={setPaymentMethod}
              onCompletePos={handleCompletePos}
            />
          </div>
        </div>
      ) : (
        <PreorderQueue
          preorders={preorders}
          busy={busy}
          onRefresh={refreshData}
          onAdvanceOrder={handleAdvanceOrder}
        />
      )}

      <PosReceipt receipt={lastReceipt} />
    </KasirShell>
  );
}
