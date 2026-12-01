/**
 * Halaman Beranda Toko Daring (/).
 * Mengambil produk aktif dari tabel products secara SSR (orce-dynamic) dan menampilkannya pada mode beranda CatalogView.
 */
import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/constants";
import { CatalogView } from "@/features/catalog/CatalogView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("is_active", true)
    .order("is_preorder", { ascending: false })
    .order("created_at", { ascending: true });

  return <CatalogView products={(data as Product[]) ?? []} mode="beranda" />;
}
