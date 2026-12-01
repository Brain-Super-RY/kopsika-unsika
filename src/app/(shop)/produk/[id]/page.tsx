/**
 * Halaman Detail Produk (/produk/[id]).
 * Memvalidasi UUID produk dan mengambil detail produk dari tabel products untuk ProductDetailClient.
 */
import React from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/server-validation";
import type { Product } from "@/lib/constants";
import { ProductDetailClient } from "@/features/catalog/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }
  const supabase = await createClient();

  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  return <ProductDetailClient product={data as Product} />;
}
