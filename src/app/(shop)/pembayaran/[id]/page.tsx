/**
 * Halaman Pembayaran Pesanan (/pembayaran/[id]).
 * Memvalidasi kepemilikan order lalu memuat detail transaksi & data QRIS/Invoice Xendit untuk PaymentClient.
 */
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/server-validation";
import { MobileShell } from "@/components/layout/MobileShell";
import {
  PaymentClient,
  type PaymentGatewayInfo,
  type PaymentOrder,
} from "@/features/payments/PaymentClient";

export const dynamic = "force-dynamic";

export default async function PembayaranPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <MobileShell hideBottomNav>
        <div className="p-gutter-xl flex flex-col items-center text-center gap-gutter-md mt-12">
          <span className="material-symbols-outlined text-[48px] text-light-primary">
            lock
          </span>
          <h1 className="font-headline text-headline-sm text-light-on-surface">
            Masuk Diperlukan
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Silakan masuk terlebih dahulu untuk mengakses halaman pembayaran.
          </p>
          <Link
            href={`/login?next=/pembayaran/${id}`}
            className="px-gutter-xl py-gutter-sm rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Masuk ke Kopsika
          </Link>
        </div>
      </MobileShell>
    );
  }

  await supabase.rpc("expire_unpaid_orders");

  const { data } = await supabase
    .from("orders")
    .select(
      "id, order_code, status, payment_method, total_amount, points_earned, expires_at, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const { data: paymentRow } = await supabase
    .from("payments")
    .select("provider, gateway_ref, invoice_url, qr_string, status")
    .eq("order_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <PaymentClient
      initialOrder={data as PaymentOrder}
      initialPayment={(paymentRow as PaymentGatewayInfo | null) ?? null}
    />
  );
}
