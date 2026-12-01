/**
 * Halaman Dashboard Admin (/admin).
 * Menampilkan ringkasan omzet, tren 7 hari terakhir (zona WIB), produk stok menipis, serta pesanan terbaru langsung dari Supabase.
 */
import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { buildWibTrendDays, formatRupiah } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  DashboardTrendChart,
  type TrendBucket,
} from "@/features/admin/DashboardTrendChart";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const now = new Date();
  const eightDaysAgoIso = new Date(
    now.getTime() - 8 * 86_400_000
  ).toISOString();

  const [
    { data: recentOrders },
    { data: weekOrders },
    { count: activePreordersCount },
    { count: readyPickupCount },
    { data: products },
    { count: activeMembersCount },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_code, channel, status, payment_method, total_amount, created_at, profiles:user_id(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("orders")
      .select("total_amount, created_at")
      .in("status", ["dibayar", "diproses", "siap_diambil", "selesai"])
      .gte("created_at", eightDaysAgoIso),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("channel", "online")
      .in("status", [
        "menunggu_pembayaran",
        "dibayar",
        "diproses",
        "siap_diambil",
      ]),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("channel", "online")
      .eq("status", "siap_diambil"),
    supabase
      .from("products")
      .select("id, stock, min_stock, is_preorder")
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "anggota")
      .eq("is_active", true),
  ]);

  const wibFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  const todayKey = wibFormatter.format(now);
  const dailyTotals = new Map<string, number>();

  for (const o of weekOrders ?? []) {
    const oKey = wibFormatter.format(new Date(o.created_at));
    dailyTotals.set(oKey, (dailyTotals.get(oKey) ?? 0) + o.total_amount);
  }

  const todaySales = dailyTotals.get(todayKey) ?? 0;
  const activePreorders = activePreordersCount ?? 0;
  const readyPickup = readyPickupCount ?? 0;

  const lowStockCount = (products ?? []).filter(
    (p) => !p.is_preorder && p.stock <= p.min_stock
  ).length;

  const buckets: TrendBucket[] = buildWibTrendDays(now, 7).map((day) => ({
    key: day.key,
    label: day.label,
    total: dailyTotals.get(day.key) ?? 0,
  }));

  const weekTotal = buckets.reduce((s, b) => s + b.total, 0);
  const latestOrders = recentOrders ?? [];

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Dashboard Kopsika
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Ringkasan operasional toko kampus, pre-order, dan keanggotaan hari
            ini.
          </p>
        </div>
        <span className="inline-flex self-start px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
          {new Intl.DateTimeFormat("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Asia/Jakarta",
          }).format(now)}
        </span>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Penjualan Hari Ini
          </span>
          <span className="font-headline text-headline-sm text-light-primary tabular-nums">
            {formatRupiah(todaySales)}
          </span>
          <span className="font-body text-body-sm text-success">
            POS &amp; Toko Daring terverifikasi
          </span>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Pesanan Pre-Order Aktif
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {activePreorders}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {readyPickup} siap diambil hari ini
          </span>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Stok Menipis
          </span>
          <span className="font-headline text-headline-sm text-light-error tabular-nums">
            {lowStockCount} Produk
          </span>
          <Link
            href="/admin/inventaris"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Perlu pengadaan ulang →
          </Link>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Anggota Aktif
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {activeMembersCount ?? 0}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Terdaftar di sistem Kopsika
          </span>
        </div>
      </section>

      <DashboardTrendChart buckets={buckets} weekTotal={weekTotal} />

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface">
            Transaksi Terbaru
          </h2>
          <Link
            href="/admin/shu#laporan"
            className="font-label text-label-md text-light-primary hover:underline"
          >
            Lihat Laporan
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  ID Transaksi
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Pelanggan / Anggota
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Kanal
                </th>
                <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-light-on-surface-variant">
                  Total
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {latestOrders.map((o: Record<string, unknown>) => {
                const st = o.status as OrderStatus;
                const meta = ORDER_STATUS_META[st];
                const prof = o.profiles as { full_name?: string } | null;
                return (
                  <tr key={String(o.id)}>
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md">
                      #{String(o.order_code)}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-title text-title-sm">
                      {prof?.full_name || "Pelanggan Umum"}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant">
                      {o.channel === "pos" ? "Kasir POS" : "Toko Daring"} (
                      {String(o.payment_method)})
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right font-title text-title-sm text-light-primary tabular-nums">
                      {formatRupiah(Number(o.total_amount))}
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <StatusBadge label={meta.label} tone={meta.tone} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
