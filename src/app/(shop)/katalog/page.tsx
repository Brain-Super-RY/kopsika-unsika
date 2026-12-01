/**
 * Halaman Katalog Produk (/katalog).
 * Mengambil seluruh produk aktif dari tabel products secara SSR (orce-dynamic) untuk ditampilkan di CatalogView.
 */
import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/constants";
import { CatalogView } from "@/features/catalog/CatalogView";

export const dynamic = "force-dynamic";

export default async function KatalogPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("is_active", true)
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  return <CatalogView products={(data as Product[]) ?? []} mode="katalog" />;
}
