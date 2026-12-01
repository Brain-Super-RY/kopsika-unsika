"use client";

/**
 * Antarmuka Kasir POS (`/kasir`) untuk transaksi gerai fisik, identifikasi
 * anggota, antrean pesanan pre-order, notifikasi suara pesanan online dibayar
 * secara realtime, serta antrean sinkronisasi offline.
 */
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
import {
  POS_PAPER_WIDTH_KEY,
  addQueuedPosOrder,
  calculateCashChange,
  markQueuedPosOrderFailed,
  readPosQueue,
  removeQueuedPosOrder,
  writePosQueue,
} from "./offlineQueue";
import { PosCartTable } from "./PosCartTable";
import { PosCheckoutPanel } from "./PosCheckoutPanel";
import { PosLowStockPanel } from "./PosLowStockPanel";
import { PosOfflineQueuePanel } from "./PosOfflineQueuePanel";
import { PosProductPicker } from "./PosProductPicker";
import { PosReceipt } from "./PosReceipt";
import { PreorderQueue } from "./PreorderQueue";
import type {
  FoundMember,
  PosLineItem,
  PreorderQueueItem,
  QueuedPosOrder,
  ReceiptData,
  ReceiptPaperWidth,
} from "./types";

const POS_DRAFT_KEY = "kopsika_pos_draft_v1";
const POS_SOUND_KEY = "kopsika_pos_sound_v1";

function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.19);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio errors when browser blocks autoplay
  }
}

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
  const [cashReceived, setCashReceived] = useState("");
  const [paperWidth, setPaperWidth] = useState<ReceiptPaperWidth>("58mm");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [incomingOrderAlert, setIncomingOrderAlert] = useState<{
    id: string;
    order_code: string;
    total_amount: number;
  } | null>(null);

  const [memberInput, setMemberInput] = useState("");
  const [foundMember, setFoundMember] = useState<FoundMember | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<ReceiptData | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedPosOrder[]>([]);
  const [draftRestored, setDraftRestored] = useState(false);
  const [realtimeReady, setRealtimeReady] = useState(false);

  const busyRef = useRef(false);
  const posIdemRef = useRef<{ sig: string; key: string } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const memberInputRef = useRef<HTMLInputElement | null>(null);
  const completePosActionRef = useRef<() => void>(() => {});
  const wasOnlineRef = useRef(isOnline);
  const soundEnabledRef = useRef(true);
  const seenPaidIdsRef = useRef<Set<string>>(
    new Set(
      initialPreorders.filter((o) => o.status === "dibayar").map((o) => o.id)
    )
  );

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const posSignature = useMemo(
    () =>
      JSON.stringify({
        cart: cart.map((c) => [c.product.id, c.quantity]),
        paymentMethod,
        memberCode: foundMember?.member_code ?? "",
      }),
    [cart, paymentMethod, foundMember]
  );

  // Restore local POS draft, offline queue, receipt paper width, and sound preference on mount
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

        const savedQueue = readPosQueue();
        if (savedQueue.length > 0) setOfflineQueue(savedQueue);

        const savedPaper = window.localStorage.getItem(POS_PAPER_WIDTH_KEY);
        if (savedPaper === "58mm" || savedPaper === "80mm") {
          setPaperWidth(savedPaper);
        }

        const savedSound = window.localStorage.getItem(POS_SOUND_KEY);
        if (savedSound === "false") {
          setSoundEnabled(false);
          soundEnabledRef.current = false;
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

  // Persist offline queue whenever it changes
  useEffect(() => {
    if (!draftRestored) return;
    writePosQueue(offlineQueue);
  }, [offlineQueue, draftRestored]);

  // Persist paper width & sound preferences
  useEffect(() => {
    if (!draftRestored) return;
    try {
      window.localStorage.setItem(POS_PAPER_WIDTH_KEY, paperWidth);
      window.localStorage.setItem(POS_SOUND_KEY, String(soundEnabled));
    } catch {
      // Ignore
    }
  }, [paperWidth, soundEnabled, draftRestored]);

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
    () =>
      products.filter(
        (p) => p.is_active && !p.is_preorder && p.stock <= p.min_stock
      ),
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
      setErrMsg(`Mohon maaf, stok ${p.name} saat ini sedang habis.`);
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

  const refreshData = useCallback(async () => {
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
  }, [refreshPreorders]);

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
        (payload) => {
          const row = payload.new as {
            id?: string;
            channel?: string;
            status?: OrderStatus;
            order_code?: string;
            total_amount?: number;
          } | null;
          if (
            row?.id &&
            row.channel === "online" &&
            row.status === "dibayar" &&
            !seenPaidIdsRef.current.has(row.id)
          ) {
            seenPaidIdsRef.current.add(row.id);
            setIncomingOrderAlert({
              id: row.id,
              order_code: row.order_code || "",
              total_amount: Number(row.total_amount ?? 0),
            });
            if (soundEnabledRef.current) {
              playOrderChime();
            }
          }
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

  const syncOfflineQueue = useCallback(
    async (targetKey?: string) => {
      if (!navigator.onLine || busyRef.current) return;
      const targets = offlineQueue.filter((q) =>
        targetKey ? q.idempotency_key === targetKey : true
      );
      if (targets.length === 0) return;

      busyRef.current = true;
      setSyncingQueue(true);
      setErrMsg(null);
      let syncedCount = 0;

      try {
        for (const entry of targets) {
          try {
            const res = await fetch("/api/pos/orders", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                items: entry.items.map((it) => ({
                  product_id: it.product_id,
                  quantity: it.quantity,
                })),
                payment_method: entry.payment_method,
                member_lookup: entry.member_lookup,
                idempotency_key: entry.idempotency_key,
              }),
            });
            const data = await res.json();
            if (!res.ok || !data?.order_code) {
              const errText =
                data?.error || `Gagal sinkron (${res.status}). Periksa stok.`;
              setOfflineQueue((prev) =>
                markQueuedPosOrderFailed(prev, entry.idempotency_key, errText)
              );
              continue;
            }

            syncedCount += 1;
            setOfflineQueue((prev) =>
              removeQueuedPosOrder(prev, entry.idempotency_key)
            );
            const cashInfo = calculateCashChange(
              data.total_amount,
              entry.cash_received
            );
            setLastReceipt({
              order_code: data.order_code,
              created_at: new Date().toISOString(),
              payment_method: entry.payment_method,
              total_amount: data.total_amount,
              points_earned: data.points_earned ?? 0,
              member_name: data.member_name ?? entry.member_name,
              member_code: data.member_code ?? entry.member_lookup,
              cashier_name: cashierName,
              cash_received: entry.cash_received,
              cash_change:
                entry.payment_method === "Tunai" && entry.cash_received
                  ? cashInfo.change
                  : null,
              is_offline_receipt: false,
              items: entry.items.map((it) => ({
                name: it.name,
                quantity: it.quantity,
                unit_price: it.unit_price,
                subtotal: it.unit_price * it.quantity,
              })),
            });
          } catch {
            setErrMsg(
              "Koneksi masih tidak stabil saat menyinkronkan antrean offline."
            );
            break;
          }
        }

        if (syncedCount > 0) {
          setStatusMsg(
            `${syncedCount} transaksi antrean offline berhasil disinkronkan ke server.`
          );
          await refreshData();
          router.refresh();
        }
      } finally {
        busyRef.current = false;
        setSyncingQueue(false);
      }
    },
    [offlineQueue, cashierName, refreshData, router]
  );

  // Auto-sync pending queued transactions when connection returns
  useEffect(() => {
    const flippedOnline = !wasOnlineRef.current && isOnline;
    wasOnlineRef.current = isOnline;
    if (
      flippedOnline &&
      draftRestored &&
      offlineQueue.some((q) => q.status === "pending")
    ) {
      void syncOfflineQueue();
    }
  }, [isOnline, draftRestored, offlineQueue, syncOfflineQueue]);

  function enqueueCurrentCartOffline(idemKey: string) {
    const parsedCash =
      paymentMethod === "Tunai" && cashReceived.trim()
        ? Number(cashReceived)
        : null;
    const cashInfo = calculateCashChange(totalAmount, parsedCash);
    const offlineCode = `OFFLINE-${Date.now().toString().slice(-6)}`;
    const queued: QueuedPosOrder = {
      id: offlineCode,
      idempotency_key: idemKey,
      created_at: new Date().toISOString(),
      payment_method: paymentMethod,
      member_lookup: foundMember?.member_code ?? null,
      member_name: foundMember?.full_name ?? null,
      total_amount: totalAmount,
      cash_received: parsedCash,
      items: cart.map((c) => ({
        product_id: c.product.id,
        name: c.product.name,
        quantity: c.quantity,
        unit_price: c.product.price,
      })),
      attempts: 0,
      status: "pending",
      last_error: null,
    };

    setOfflineQueue((prev) => addQueuedPosOrder(prev, queued));
    setLastReceipt({
      order_code: offlineCode,
      created_at: queued.created_at,
      payment_method: paymentMethod,
      total_amount: totalAmount,
      points_earned: estPoints,
      member_name: foundMember?.full_name ?? null,
      member_code: foundMember?.member_code ?? null,
      cashier_name: cashierName,
      cash_received: parsedCash,
      cash_change:
        paymentMethod === "Tunai" && parsedCash ? cashInfo.change : null,
      is_offline_receipt: true,
      items: cart.map((c) => ({
        name: c.product.name,
        quantity: c.quantity,
        unit_price: c.product.price,
        subtotal: c.product.price * c.quantity,
      })),
    });
    setStatusMsg(
      `Transaksi #${offlineCode} disimpan ke antrean offline (${formatRupiah(
        totalAmount
      )}) dan siap dicetak.`
    );
    posIdemRef.current = null;
    setCart([]);
    setFoundMember(null);
    setMemberInput("");
    setCashReceived("");
    try {
      window.localStorage.removeItem(POS_DRAFT_KEY);
    } catch {
      // Ignore
    }
  }

  async function handleCompletePos() {
    if (cart.length === 0 || busyRef.current) return;
    setErrMsg(null);
    setStatusMsg(null);

    const parsedCash =
      paymentMethod === "Tunai" && cashReceived.trim()
        ? Number(cashReceived)
        : null;
    const cashCheck = calculateCashChange(totalAmount, parsedCash);
    if (paymentMethod === "Tunai" && !cashCheck.sufficient) {
      setErrMsg(
        `Uang tunai kurang ${formatRupiah(cashCheck.change)} dari total tagihan.`
      );
      return;
    }

    if (!posIdemRef.current || posIdemRef.current.sig !== posSignature) {
      const gen =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      posIdemRef.current = { sig: posSignature, key: gen };
    }

    const activeIdemKey = posIdemRef.current.key;
    if (!navigator.onLine) {
      enqueueCurrentCartOffline(activeIdemKey);
      return;
    }

    busyRef.current = true;
    setBusy(true);
    try {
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
          idempotency_key: activeIdemKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.order_code) {
        if (res.status === 409 || res.status === 400) {
          posIdemRef.current = null;
        }
        setErrMsg(
          data?.error ||
            "Mohon maaf, transaksi POS belum dapat diselesaikan. Draf barang masih tersimpan, silakan ulangi."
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
        cashier_name: cashierName,
        cash_received: parsedCash,
        cash_change:
          paymentMethod === "Tunai" && parsedCash ? cashCheck.change : null,
        is_offline_receipt: false,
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
      setCashReceived("");
      try {
        window.localStorage.removeItem(POS_DRAFT_KEY);
      } catch {
        // Ignore
      }
      await refreshData();
      router.refresh();
    } catch {
      enqueueCurrentCartOffline(activeIdemKey);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    completePosActionRef.current = () => {
      void handleCompletePos();
    };
  });

  // Cashier keyboard shortcuts: F2 Scan, F4 Member, F8 Checkout, F9 Print
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        setTab("pos");
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === "F4") {
        e.preventDefault();
        setTab("pos");
        setTimeout(() => memberInputRef.current?.focus(), 0);
      } else if (e.key === "F8") {
        if (tab === "pos") {
          e.preventDefault();
          completePosActionRef.current();
        }
      } else if (e.key === "F9") {
        if (lastReceipt) {
          e.preventDefault();
          window.print();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, lastReceipt]);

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
      <div className="mb-gutter-md flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">
              F2
            </kbd>{" "}
            Scan
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">
              F4
            </kbd>{" "}
            Anggota
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">
              F8
            </kbd>{" "}
            Bayar
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-mono text-[11px]">
              F9
            </kbd>{" "}
            Cetak
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-secondary-container font-label text-label-sm text-light-on-surface transition-colors duration-120"
          >
            <span className="material-symbols-outlined text-[15px] text-light-primary">
              {soundEnabled ? "notifications_active" : "notifications_off"}
            </span>
            <span>{soundEnabled ? "Suara Aktif" : "Suara Mati"}</span>
          </button>
          <StatusBadge
            label={
              !isOnline
                ? "Offline — Antrean Lokal Aktif"
                : realtimeReady
                ? "Online • Real-Time"
                : "Koneksi Online"
            }
            tone={isOnline ? "success" : "warning"}
            icon={isOnline ? (realtimeReady ? "sync" : "wifi") : "wifi_off"}
          />
        </div>
      </div>

      {incomingOrderAlert ? (
        <div
          role="status"
          className="mb-gutter-md rounded-lg bg-warning-container text-on-warning-container border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm no-print"
        >
          <div className="flex items-center gap-2 font-body text-body-sm">
            <span className="material-symbols-outlined text-[20px] text-warning">
              notifications_active
            </span>
            <span>
              Pesanan online baru{" "}
              <strong>#{incomingOrderAlert.order_code}</strong> (
              {formatRupiah(incomingOrderAlert.total_amount)}) telah dibayar dan
              siap diproses.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab("preorder");
                setIncomingOrderAlert(null);
              }}
              className="px-gutter-sm py-1 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm"
            >
              Buka Antrean Pre-Order
            </button>
            <button
              type="button"
              onClick={() => setIncomingOrderAlert(null)}
              className="px-gutter-sm py-1 rounded-lg border border-light-outline-variant font-label text-label-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : null}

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
        <div className="flex flex-col gap-gutter-lg no-print">
          <PosOfflineQueuePanel
            queue={offlineQueue}
            isOnline={isOnline}
            syncing={syncingQueue}
            onSyncAll={() => void syncOfflineQueue()}
            onRetryOne={(key) => void syncOfflineQueue(key)}
            onDiscardOne={(key) =>
              setOfflineQueue((prev) => removeQueuedPosOrder(prev, key))
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
            <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
              <PosProductPicker
                searchQuery={searchQuery}
                matches={searchMatches}
                searchInputRef={searchInputRef}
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
                memberInputRef={memberInputRef}
                foundMember={foundMember}
                memberError={memberError}
                estPoints={estPoints}
                totalQty={totalQty}
                totalAmount={totalAmount}
                paymentMethod={paymentMethod}
                cashReceived={cashReceived}
                paperWidth={paperWidth}
                isOnline={isOnline}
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
                onCashReceivedChange={setCashReceived}
                onPaperWidthChange={setPaperWidth}
                onCompletePos={() => void handleCompletePos()}
                onPrintReceipt={() => window.print()}
              />
            </div>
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

      <PosReceipt
        receipt={lastReceipt}
        paperWidth={paperWidth}
        cashierName={cashierName}
      />
    </KasirShell>
  );
}
