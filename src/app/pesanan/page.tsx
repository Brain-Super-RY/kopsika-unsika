import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  formatRupiah,
  formatShortDate,
  formatTimeWib,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/kopsika";
import { MobileShell } from "@/components/MobileShell";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

interface OrderWithItems {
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

const TIMELINE_STEPS: Array<{
  key: OrderStatus;
  title: string;
  descDone: string;
  descPending: string;
}> = [
  {
    key: "dibayar",
    title: "Dibayar",
    descDone: "Pembayaran terverifikasi oleh sistem Kopsika",
    descPending: "Menunggu penyelesaian pembayaran",
  },
  {
    key: "diproses",
    title: "Diproses",
    descDone: "Pesanan disiapkan oleh petugas Kopsika",
    descPending: "Menunggu petugas menyiapkan pesanan",
  },
  {
    key: "siap_diambil",
    title: "Siap Diambil",
    descDone: "Silakan ambil di Gerai Kopsika Gedung Rektorat",
    descPending: "Menunggu pesanan siap di gerai",
  },
  {
    key: "selesai",
    title: "Selesai",
    descDone: "Pesanan telah diterima oleh pembeli",
    descPending: "Menunggu konfirmasi serah terima",
  },
];

const STEP_RANK: Record<OrderStatus, number> = {
  menunggu_pembayaran: 0,
  dibayar: 1,
  diproses: 2,
  siap_diambil: 3,
  selesai: 4,
  dibatalkan: -1,
};

export default async function PesananPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <MobileShell activeTab="pesanan">
        <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Status Pesanan
          </h1>
        </header>
        <main className="px-gutter-lg py-gutter-xl">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[44px] text-light-primary">
              receipt_long
            </span>
            <h2 className="font-title text-title-md text-light-on-surface">
              Masuk untuk Melacak Pesanan
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Lihat status pembayaran, jadwal pengambilan pre-order, dan
              riwayat belanja koperasi Anda.
            </p>
            <Link
              href="/login?next=/pesanan"
              className="px-gutter-xl py-gutter-sm rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Masuk ke Kopsika
            </Link>
          </div>
        </main>
      </MobileShell>
    );
  }

  await supabase.rpc("expire_unpaid_orders");

  const { data } = await supabase
    .from("orders")
    .select(
      "id, order_code, status, payment_method, total_amount, pickup_note, paid_at, created_at, order_items(id, product_name, quantity)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const orders = (data as OrderWithItems[]) ?? [];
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
            {/* Active Order Card + 4-Step Timeline */}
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
                  tone={
                    ORDER_STATUS_META[activeOrder.status].tone === "gold"
                      ? "gold"
                      : ORDER_STATUS_META[activeOrder.status].tone === "success"
                      ? "success"
                      : ORDER_STATUS_META[activeOrder.status].tone === "error"
                      ? "error"
                      : "warning"
                  }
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

              {activeOrder.status !== "dibatalkan" ? (
                <ol className="flex flex-col gap-gutter-md border-t border-light-outline-variant pt-gutter-md">
                  {TIMELINE_STEPS.map((step, idx) => {
                    const currentRank = STEP_RANK[activeOrder.status];
                    const stepRank = STEP_RANK[step.key];
                    const reached = currentRank >= stepRank;
                    const isCurrent = currentRank === stepRank;

                    return (
                      <li
                        key={step.key}
                        className="flex items-start gap-gutter-md"
                      >
                        <div className="flex flex-col items-center">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                              isCurrent
                                ? "bg-light-primary text-light-on-primary border-light-primary"
                                : reached
                                ? "bg-success-container text-on-success-container border-success"
                                : "bg-light-surface-container-low text-light-outline border-light-outline-variant"
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              {reached ? "check" : "schedule"}
                            </span>
                          </span>
                          {idx < TIMELINE_STEPS.length - 1 ? (
                            <span
                              className={`w-0.5 h-6 mt-1 ${
                                reached ? "bg-success/40" : "bg-light-outline-variant"
                              }`}
                            />
                          ) : null}
                        </div>
                        <div className="pt-0.5">
                          <p
                            className={`font-title text-title-sm ${
                              reached
                                ? "text-light-on-surface"
                                : "text-light-on-surface-variant"
                            }`}
                          >
                            {step.title}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {reached ? step.descDone : step.descPending}
                            {step.key === "dibayar" && activeOrder.paid_at
                              ? ` • ${formatTimeWib(activeOrder.paid_at)}`
                              : ""}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </section>

            {/* Other Orders */}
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
