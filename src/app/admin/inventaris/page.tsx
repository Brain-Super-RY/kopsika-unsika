import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/kopsika";
import { InventoryClient } from "@/components/InventoryClient";

export const dynamic = "force-dynamic";

export default async function AdminInventarisPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin/inventaris");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/");
  }

  const { data: products } = await supabase
    .from("products")
    .select("*")
    .order("stock", { ascending: true });

  return (
    <InventoryClient
      initialProducts={(products as Product[]) ?? []}
      adminName={profile.full_name}
    />
  );
}
