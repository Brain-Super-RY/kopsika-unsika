/**
 * Halaman Portal Akun (/akun).
 * Memvalidasi sesi user lalu memuat profil, riwayat pesanan, riwayat poin, estimasi SHU, dan status pengajuan aktivasi anggota.
 */
import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { MembershipRequest, OrderStatus, Profile } from "@/lib/constants";
import { MobileShell } from "@/components/layout/MobileShell";
import { MemberPortalClient } from "@/features/members/MemberPortalClient";

export const dynamic = "force-dynamic";

export default async function AkunPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <MobileShell activeTab="akun">
        <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Portal Anggota
          </h1>
        </header>
        <main className="px-gutter-lg py-gutter-xl">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[48px] text-light-primary">
              account_circle
            </span>
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Masuk ke Akun Kopsika
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                Cek kartu anggota digital, total poin belanja, serta estimasi
                SHU tahunan Anda.
              </p>
            </div>
            <Link
              href="/login?next=/akun"
              className="px-gutter-xl py-gutter-sm rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Masuk / Daftar
            </Link>
          </div>
        </main>
      </MobileShell>
    );
  }

  const [
    { data: profile },
    { data: orders },
    { data: points },
    { data: shu },
    { data: latestRequest },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("orders")
      .select("id, order_code, total_amount, status, points_earned, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("point_ledger")
      .select("id, points, description, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("shu_distributions")
      .select("fiscal_year, shu_amount")
      .eq("user_id", user.id)
      .order("fiscal_year", { ascending: true }),
    supabase
      .from("membership_requests")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!profile) {
    return (
      <MobileShell activeTab="akun">
        <div className="p-gutter-xl text-center">
          Profil anggota tidak ditemukan.
        </div>
      </MobileShell>
    );
  }

  return (
    <MemberPortalClient
      profile={profile as Profile}
      orders={
        (orders as Array<{
          id: string;
          order_code: string;
          total_amount: number;
          status: OrderStatus;
          points_earned: number;
          created_at: string;
        }>) ?? []
      }
      points={points ?? []}
      shuHistory={shu ?? []}
      latestMembershipRequest={(latestRequest as MembershipRequest | null) ?? null}
    />
  );
}
