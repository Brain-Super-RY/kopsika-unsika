import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/kopsika";
import { MembersClient } from "@/components/MembersClient";

export const dynamic = "force-dynamic";

export default async function AdminAnggotaPage() {
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("profiles")
    .select("*")
    .order("points_balance", { ascending: false });

  return <MembersClient initialMembers={(members as Profile[]) ?? []} />;
}
