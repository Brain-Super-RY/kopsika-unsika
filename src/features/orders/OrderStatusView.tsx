"use client";

/**
 * Tampilan daftar dan pelacakan status pesanan pembeli, dilengkapi pembatalan mandiri dan tautan unduh struk PDF A4.
 */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { formatRupiah, formatShortDate } from "@/lib/utils";
import { MobileShell } from "@/components/layout/MobileShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { OrderTimeline } from "./OrderTimeline";

export interface OrderWithItems {
  id: string;
  order_code: string;
  status: OrderStatus;
  payment_method: string;
  total_amount: number;
  pickup_note: string | null;
  paid_at: string | null;
  created_at: string;
  order_items: Array<{
    id: string;
    product_name: string;
    variant_label: string | null;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
}

export function OrderStatusView({
  orders: initialOrders,
  userId,
}: {
  orders: OrderWithItems[];
  userId: string;
}) {
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [realtimeReady, setRealtimeReady] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshOrders = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select(
        "id, order_code, status, payment_method, total_amount, pickup_note, paid_at, created_at, order_items(id, product_name, variant_label, quantity, unit_price, subtotal)"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (data) {
      setOrders(data as OrderWithItems[]);
    }
  }, [userId]);

  async function handleCancelOrder(orderId: string) {
    setCancellingId(orderId);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error || "Gagal membatalkan pesanan.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: "dibatalkan" } : o
        )
      );
      setConfirmCancelId(null);
      setLiveNotice(
        "Pesanan berhasil dibatalkan dan stok produk telah dikembalikan."
      );
    } catch {
      setActionError("Koneksi terputus saat membatalkan pesanan.");
    } finally {
      setCancellingId(null);
    }
  }

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`kopsika-buyer-orders-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const nextRow = payload.new as {
              id?: string;
              order_code?: string;
              status?: OrderStatus;
              paid_at?: string | null;
            };
            if (!nextRow?.id || !nextRow?.status) return;
            setOrders((prev) => {
              const exists = prev.some((o) => o.id === nextRow.id);
              if (!exists) return prev;
              return prev.map((o) =>
                o.id === nextRow.id
                  ? {
                      ...o,
                      status: nextRow.status ?? o.status,
                      paid_at:
                        nextRow.paid_at !== undefined
                          ? nextRow.paid_at
                          : o.paid_at,
                    }
                  : o
              );
            });
            const label =
              ORDER_STATUS_META[nextRow.status]?.label ?? nextRow.status;
            if (nextRow.order_code) {
              setLiveNotice(
                `Status #${nextRow.order_code} diperbarui menjadi ${label}.`
              );
            }
            return;
          }
          void refreshOrders();
        }
      )
      .subscribe((status) => {
        setRealtimeReady(status === "SUBSCRIBED");
      });

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshOrders();
      }
    };
    window.addEventListener("focus", handleVisible);
    document.addEventListener("visibilitychange", handleVisible);

    return () => {
      window.removeEventListener("focus", handleVisible);
      document.removeEventListener("visibilitychange", handleVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId, refreshOrders]);

  const activeOrder =
    (selectedOrderId
      ? orders.find((o) => o.id === selectedOrderId)
      : undefined) ??
    orders.find((o) => o.status !== "selesai" && o.status !== "dibatalkan") ??
    orders[0];

  const otherOrders = activeOrder
    ? orders.filter((o) => o.id !== activeOrder.id)
    : [];

  return (
    <MobileShell activeTab="pesanan">
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              Status Pesanan
            </h1>
            {realtimeReady ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px]">
                <span className="material-symbols-outlined text-[12px]">
                  sync
                </span>
                <span>Real-Time</span>
              </span>
            ) : null}
          </div>
          {activeOrder ? (
            <span className="font-mono text-mono-md text-light-on-surface-variant">
              #{activeOrder.order_code}
            </span>
          ) : null}
        </div>
        <Link
          href="/katalog"
          className="font-label text-label-md text-light-primary hover:underline shrink-0"
        >
          Belanja Lagi
        </Link>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {liveNotice ? (
          <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm flex items-center justify-between gap-2">
            <span>{liveNotice}</span>
            <button
              type="button"
              onClick={() => setLiveNotice(null)}
              aria-label="Tutup notifikasi"
              className="text-xs underline shrink-0"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {!activeOrder ? (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[44px] text-light-outline">
              shopping_bag
            </span>
            <p className="font-title text-title-md text-light-on-surface">
              Belum Ada Pesanan
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Pesanan Anda dari toko daring maupun kasir POS akan muncul di
              sini.
            </p>
            <Link
              href="/katalog"
              className="px-gutter-lg py-gutter-sm rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Mulai Belanja
            </Link>
          </section>
        ) : (
          <>
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <span className="font-mono text-mono-md text-light-on-surface-variant block">
                    ID: #{activeOrder.order_code}
                  </span>
                  <h2 className="font-title text-title-md text-light-on-surface mt-0.5">
                    {activeOrder.order_items[0]?.product_name || "Pesanan Kopsika"}
                    {activeOrder.order_items.length > 1
                      ? ` + ${activeOrder.order_items.length - 1} lainnya`
                      : ""}
                  </h2>
                  <p className="font-title text-title-md text-light-primary tabular-nums mt-1">
                    {formatRupiah(activeOrder.total_amount)}
                  </p>
                </div>
                <StatusBadge
                  label={ORDER_STATUS_META[activeOrder.status].label}
                  tone={ORDER_STATUS_META[activeOrder.status].tone}
                />
              </div>

              {activeOrder.order_items.length > 0 ? (
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-col gap-1.5">
                  {activeOrder.order_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-gutter-sm font-body text-body-sm"
                    >
                      <div className="min-w-0">
                        <span className="text-light-on-surface font-medium block truncate">
                          {item.product_name}
                          {item.variant_label ? ` (${item.variant_label})` : ""}
                        </span>
                        <span className="text-light-on-surface-variant tabular-nums text-[12px]">
                          {item.quantity} x {formatRupiah(item.unit_price)}
                        </span>
                      </div>
                      <span className="text-light-on-surface tabular-nums shrink-0 font-medium">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </div>
                  ))}
                  {activeOrder.pickup_note ? (
                    <p className="font-body text-[12px] text-light-on-surface-variant pt-1 border-t border-light-outline-variant/60">
                      Catatan: {activeOrder.pickup_note}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {actionError ? (
                <div
                  role="alert"
                  className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
                >
                  {actionError}
                </div>
              ) : null}

              {activeOrder.status === "menunggu_pembayaran" ? (
                <div className="flex flex-col gap-gutter-sm">
                  <Link
                    href={`/pembayaran/${activeOrder.id}`}
                    className="w-full py-gutter-sm px-gutter-md rounded-lg bg-light-primary text-light-on-primary text-center font-label text-label-lg"
                  >
                    Lanjutkan Pembayaran ({activeOrder.payment_method})
                  </Link>

                  <div className="grid grid-cols-2 gap-gutter-xs">
                    <a
                      href={`/api/orders/${activeOrder.id}/receipt`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-gutter-xs px-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-secondary-container text-light-on-surface font-label text-label-md text-center inline-flex items-center justify-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        picture_as_pdf
                      </span>
                      <span>Unduh Bukti (PDF)</span>
                    </a>
                    <button
                      type="button"
                      disabled={cancellingId === activeOrder.id}
                      onClick={() => {
                        setActionError(null);
                        setConfirmCancelId(
                          confirmCancelId === activeOrder.id
                            ? null
                            : activeOrder.id
                        );
                      }}
                      className="py-gutter-xs px-gutter-sm rounded-lg border border-light-error/40 text-light-error hover:bg-light-error-container/50 font-label text-label-md inline-flex items-center justify-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        cancel
                      </span>
                      <span>Batalkan Pesanan</span>
                    </button>
                  </div>

                  {confirmCancelId === activeOrder.id ? (
                    <div className="rounded-lg bg-light-error-container/60 border border-light-error/30 p-gutter-sm flex flex-col gap-gutter-xs">
                      <p className="font-body text-body-sm text-light-on-error-container">
                        Batalkan pesanan #{activeOrder.order_code}? Stok produk
                        akan dikembalikan otomatis.
                      </p>
                      <div className="flex gap-gutter-xs justify-end">
                        <button
                          type="button"
                          disabled={cancellingId === activeOrder.id}
                          onClick={() => setConfirmCancelId(null)}
                          className="px-gutter-sm py-1 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface"
                        >
                          Tidak
                        </button>
                        <button
                          type="button"
                          disabled={cancellingId === activeOrder.id}
                          onClick={() => handleCancelOrder(activeOrder.id)}
                          className="px-gutter-sm py-1 rounded-lg bg-light-error text-white font-label text-label-sm disabled:opacity-60"
                        >
                          {cancellingId === activeOrder.id
                            ? "Membatalkan..."
                            : "Ya, Batalkan"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <a
                  href={`/api/orders/${activeOrder.id}/receipt`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-gutter-xs px-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-secondary-container text-light-on-surface font-label text-label-md text-center inline-flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    picture_as_pdf
                  </span>
                  <span>Unduh Bukti (PDF)</span>
                </a>
              )}

              <OrderTimeline
                status={activeOrder.status}
                paidAt={activeOrder.paid_at}
              />
            </section>

            {otherOrders.length > 0 ? (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Pesanan Lainnya
                </h2>
                {otherOrders.map((o) => {
                  const meta = ORDER_STATUS_META[o.status];
                  const first = o.order_items[0];
                  const summary = first
                    ? `${first.product_name} (${first.quantity}x)${
                        o.order_items.length > 1
                          ? ` + ${o.order_items.length - 1} lainnya`
                          : ""
                      }`
                    : "Pesanan Kopsika";

                  return (
                    <article
                      key={o.id}
                      className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(o.id)}
                        className="min-w-0 text-left flex-1 hover:opacity-80 transition-opacity"
                      >
                        <span className="font-mono text-mono-md text-light-on-surface-variant block">
                          #{o.order_code}
                        </span>
                        <h3 className="font-title text-title-sm text-light-on-surface truncate">
                          {summary}
                        </h3>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {formatShortDate(o.created_at)} •{" "}
                          {formatRupiah(o.total_amount)}
                        </span>
                      </button>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <StatusBadge label={meta.label} tone={meta.tone} />
                        {o.status === "menunggu_pembayaran" ? (
                          <Link
                            href={`/pembayaran/${o.id}`}
                            className="font-label text-label-sm text-light-primary hover:underline"
                          >
                            Bayar
                          </Link>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : null}
          </>
        )}
      </main>
    </MobileShell>
  );
}
