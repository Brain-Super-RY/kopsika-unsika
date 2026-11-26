import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/kopsika";
import { InventoryClient } from "@/components/InventoryClient";

export const dynamic = "force-dynamic";

export default async function AdminInventarisPage() {
  const supabase = await createClient();
  const { data: products } = await supabase
    .from("products")
    .select("*")
    .order("stock", { ascending: true });

  return <InventoryClient initialProducts={(products as Product[]) ?? []} />;
}
