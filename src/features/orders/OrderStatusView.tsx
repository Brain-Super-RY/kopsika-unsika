import React from "react";
import Link from "next/link";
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
    quantity: number;
  }>;
}

export function OrderStatusView({ orders }: { orders: OrderWithItems[] }) {
  const activeOrder =
    orders.find(
      (o) => o.status !== "selesai" && o.status !== "dibatalkan"
    ) ?? orders[0];
  const otherOrders = activeOrder
    ? orders.filter((o) => o.id !== activeOrder.id)
    : [];

  return (
    <MobileShell activeTab="pesanan">
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <div>
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Status Pesanan
          </h1>
          {activeOrder ? (
            <span className="font-mono text-mono-md text-light-on-surface-variant">
              #{activeOrder.order_code}
            </span>
          ) : null}
        </div>
        <Link
          href="/katalog"
          className="font-label text-label-md text-light-primary hover:underline"
        >
          Belanja Lagi
        </Link>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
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

              {activeOrder.status === "menunggu_pembayaran" ? (
                <Link
                  href={`/pembayaran/${activeOrder.id}`}
                  className="w-full py-gutter-sm px-gutter-md rounded-lg bg-light-primary text-light-on-primary text-center font-label text-label-lg"
                >
                  Lanjutkan Pembayaran ({activeOrder.payment_method})
                </Link>
              ) : null}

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
                      <div className="min-w-0">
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
                      </div>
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
