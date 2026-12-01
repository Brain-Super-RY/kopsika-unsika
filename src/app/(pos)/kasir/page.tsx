/**
 * Halaman Kasir POS (/kasir).
 * Memverifikasi role kasir/dmin aktif lalu memuat katalog produk dan antrean pesanan online/pre-order untuk PosClient.
 */
import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus, Product } from "@/lib/constants";
import { PosClient } from "@/features/pos/PosClient";
import type { PreorderQueueItem } from "@/features/pos/types";

export const dynamic = "force-dynamic";

export default async function KasirPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/kasir");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile?.is_active ||
    (profile.role !== "kasir" && profile.role !== "admin")
  ) {
    redirect("/");
  }

  await supabase.rpc("expire_unpaid_orders");

  const [{ data: products }, { data: orders }] = await Promise.all([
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

  const preorders: PreorderQueueItem[] = (orders ?? []).map(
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

  return (
    <PosClient
      initialProducts={(products as Product[]) ?? []}
      initialPreorders={preorders}
      cashierName={profile.full_name}
      role={profile.role}
    />
  );
}
