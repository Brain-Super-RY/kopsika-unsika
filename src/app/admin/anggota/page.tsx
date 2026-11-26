import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/kopsika";
import { MembersClient } from "@/components/MembersClient";

export const dynamic = "force-dynamic";

export default async function AdminAnggotaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin/anggota");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/");
  }

  const { data: members } = await supabase
    .from("profiles")
    .select("*")
    .order("points_balance", { ascending: false });

  return (
    <MembersClient
      initialMembers={(members as Profile[]) ?? []}
      adminName={profile.full_name}
    />
  );
}
