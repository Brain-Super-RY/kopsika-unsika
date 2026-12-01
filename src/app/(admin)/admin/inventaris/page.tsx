/**
 * Halaman Admin Inventaris (/admin/inventaris).
 * Mengambil katalog produk dan 40 log perubahan stok terbaru (inventory_logs) secara SSR untuk diteruskan ke InventoryClient.
 */
import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/constants";
import { InventoryClient } from "@/features/inventory/InventoryClient";
import type {
  InventoryLogReason,
  InventoryLogRow,
} from "@/features/inventory/InventoryLogsTable";

export const dynamic = "force-dynamic";

export default async function AdminInventarisPage() {
  const supabase = await createClient();
  const [{ data: products }, { data: rawLogs }] = await Promise.all([
    supabase.from("products").select("*").order("stock", { ascending: true }),
    supabase
      .from("inventory_logs")
      .select(
        "id, product_id, change_qty, stock_after, reason, note, created_at, products:product_id(name, sku), profiles:actor_id(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  const initialLogs: InventoryLogRow[] = (rawLogs ?? []).map(
    (r: Record<string, unknown>) => {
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
    }
  );

  return (
    <InventoryClient
      initialProducts={(products as Product[]) ?? []}
      initialLogs={initialLogs}
    />
  );
}
