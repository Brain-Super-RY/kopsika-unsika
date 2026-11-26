import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ShuReportsClient,
  type SalesSummaryOrder,
  type ShuDistRow,
} from "@/components/ShuReportsClient";

export const dynamic = "force-dynamic";

export default async function AdminShuPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin/shu");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/");
  }

  const fiscalYear = 2026;

  const [{ data: period }, { data: distRows }, { data: orders }] =
    await Promise.all([
      supabase
        .from("shu_periods")
        .select("*")
        .eq("fiscal_year", fiscalYear)
        .maybeSingle(),
      supabase
        .from("shu_distributions")
        .select(
          "id, user_id, member_total_transactions, share_ratio, shu_amount, profiles:user_id(full_name, member_code)"
        )
        .eq("fiscal_year", fiscalYear)
        .order("shu_amount", { ascending: false }),
      supabase
        .from("orders")
        .select("id, channel, status, total_amount, created_at")
        .order("created_at", { ascending: false }),
    ]);

  const mappedDist: ShuDistRow[] = (distRows ?? []).map(
    (r: Record<string, unknown>) => {
      const prof = r.profiles as
        | { full_name?: string; member_code?: string }
        | null;
      return {
        id: String(r.id),
        user_id: String(r.user_id),
        full_name: prof?.full_name || "Anggota",
        member_code: prof?.member_code || "-",
        member_total_transactions: Number(r.member_total_transactions),
        share_ratio: Number(r.share_ratio),
        shu_amount: Number(r.shu_amount),
      };
    }
  );

  return (
    <ShuReportsClient
      adminName={profile.full_name}
      initialYear={fiscalYear}
      initialPool={period?.total_pool ?? 42500000}
      initialDistributions={mappedDist}
      orders={(orders as SalesSummaryOrder[]) ?? []}
    />
  );
}
