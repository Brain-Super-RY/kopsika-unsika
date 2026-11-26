import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  formatCompactRupiah,
  formatRupiah,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/kopsika";
import { AdminShell } from "@/components/AdminShell";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/");
  }

  const [
    { data: allOrders },
    { data: products },
    { count: activeMembersCount },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_code, channel, status, payment_method, total_amount, created_at, profiles:user_id(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("products").select("id, stock, min_stock, is_preorder"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "anggota")
      .eq("is_active", true),
  ]);

  const orders = allOrders ?? [];
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  const paidStatuses = new Set(["dibayar", "diproses", "siap_diambil", "selesai"]);

  const todaySales = orders
    .filter((o) => {
      const dKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
      }).format(new Date(o.created_at));
      return dKey === todayKey && paidStatuses.has(o.status);
    })
    .reduce((sum, o) => sum + o.total_amount, 0);

  const activePreorders = orders.filter(
    (o) =>
      o.channel === "online" &&
      ["menunggu_pembayaran", "dibayar", "diproses", "siap_diambil"].includes(
        o.status
      )
  ).length;
  const readyPickup = orders.filter((o) => o.status === "siap_diambil").length;

  const lowStockCount = (products ?? []).filter(
    (p) => !p.is_preorder && p.stock <= p.min_stock
  ).length;

  // 7-day trend buckets
  const now = new Date();
  const buckets = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - idx));
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
    }).format(d);
    const label = DAY_LABELS[d.getDay()];
    const total = orders
      .filter((o) => {
        const ok = paidStatuses.has(o.status);
        const oKey = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
        }).format(new Date(o.created_at));
        return ok && oKey === key;
      })
      .reduce((s, o) => s + o.total_amount, 0);
    return { key, label, total };
  });

  const weekTotal = buckets.reduce((s, b) => s + b.total, 0);
  const maxDayTotal = Math.max(1, ...buckets.map((b) => b.total));

  return (
    <AdminShell activeNav="dashboard" adminName={profile.full_name}>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Dashboard Kopsika
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Ringkasan operasional toko kampus, pre-order, dan keanggotaan hari ini.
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

      {/* 4 KPI Cards */}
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

      {/* 7-Day Trend Bar Chart */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Tren Penjualan 7 Hari Terakhir
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Gabungan transaksi POS kasir dan toko daring
            </p>
          </div>
          <span className="font-title text-title-md text-light-primary tabular-nums">
            Total: {formatRupiah(weekTotal)}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-gutter-md items-end h-44 pt-gutter-lg border-b border-light-outline-variant">
          {buckets.map((b, idx) => {
            const pct =
              b.total > 0
                ? Math.max(14, Math.round((b.total / maxDayTotal) * 90))
                : 6;
            const isToday = idx === buckets.length - 1;
            return (
              <div
                key={b.key}
                className="flex flex-col items-center justify-end h-full gap-1"
              >
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {b.total > 0 ? formatCompactRupiah(b.total) : "0"}
                </span>
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full max-w-[44px] rounded-t ${
                    isToday ? "bg-light-primary" : "bg-gold-bright"
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-7 gap-gutter-md text-center">
          {buckets.map((b, idx) => (
            <span
              key={b.key}
              className={`font-label text-label-sm ${
                idx === buckets.length - 1
                  ? "text-light-primary"
                  : "text-light-on-surface-variant"
              }`}
            >
              {b.label}
            </span>
          ))}
        </div>
      </section>

      {/* Recent Transactions Table */}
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
              {orders.slice(0, 10).map((o: Record<string, unknown>) => {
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
                      <StatusBadge
                        label={meta.label}
                        tone={
                          meta.tone === "gold"
                            ? "gold"
                            : meta.tone === "success"
                            ? "success"
                            : meta.tone === "error"
                            ? "error"
                            : "warning"
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
