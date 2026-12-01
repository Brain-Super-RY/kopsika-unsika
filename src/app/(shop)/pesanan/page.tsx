/**
 * Halaman Status & Riwayat Pesanan (/pesanan).
 * Mengambil daftar pesanan milik pengguna yang sedang login (atau semua pesanan untuk kasir/admin) untuk OrderStatusView.
 */
import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { MobileShell } from "@/components/layout/MobileShell";
import {
  OrderStatusView,
  type OrderWithItems,
} from "@/features/orders/OrderStatusView";

export const dynamic = "force-dynamic";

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
      "id, order_code, status, payment_method, total_amount, pickup_note, paid_at, created_at, order_items(id, product_name, variant_label, quantity, unit_price, subtotal)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <OrderStatusView
      orders={(data as OrderWithItems[]) ?? []}
      userId={user.id}
    />
  );
}
