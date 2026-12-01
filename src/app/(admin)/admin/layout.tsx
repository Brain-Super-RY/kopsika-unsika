/**
 * Layout khusus rute /admin/*. Memvalidasi sesi dan role dmin aktif di server sebelum merender AdminShell beserta sidebar.
 */
import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/components/layout/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "admin") {
    redirect(profile?.is_active && profile.role === "kasir" ? "/kasir" : "/");
  }

  return <AdminShell adminName={profile.full_name}>{children}</AdminShell>;
}
