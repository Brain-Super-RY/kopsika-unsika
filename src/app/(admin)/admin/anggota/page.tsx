/**
 * Halaman Admin Anggota & Poin (/admin/anggota).
 * Mengambil daftar profil anggota dan pengajuan aktivasi keanggotaan (membership_requests) dari Supabase secara SSR untuk dikelola di MembersClient.
 */
import React from "react";
import { createClient } from "@/lib/supabase/server";
import type { MembershipRequest, Profile } from "@/lib/constants";
import { MembersClient } from "@/features/members/MembersClient";

export const dynamic = "force-dynamic";

export default async function AdminAnggotaPage() {
  const supabase = await createClient();
  const [{ data: members }, { data: requests }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .order("points_balance", { ascending: false }),
    supabase
      .from("membership_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <MembersClient
      initialMembers={(members as Profile[]) ?? []}
      initialRequests={(requests as MembershipRequest[]) ?? []}
    />
  );
}
