"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/kopsika";
import { AdminShell } from "./AdminShell";

export interface ShuDistRow {
  id: string;
  user_id: string;
  full_name: string;
  member_code: string;
  member_total_transactions: number;
  share_ratio: number;
  shu_amount: number;
}

export interface SalesSummaryOrder {
  id: string;
  channel: "online" | "pos";
  status: string;
  total_amount: number;
  created_at: string;
}

export function ShuReportsClient({
  adminName,
  initialYear,
  initialPool,
  initialDistributions,
  orders,
}: {
  adminName: string;
  initialYear: number;
  initialPool: number;
  initialDistributions: ShuDistRow[];
  orders: SalesSummaryOrder[];
}) {
  const router = useRouter();
  const [fiscalYear, setFiscalYear] = useState(initialYear);
  const [poolAmount, setPoolAmount] = useState(String(initialPool));
  const [distributions, setDistributions] =
    useState<ShuDistRow[]>(initialDistributions);

  const [fromDate, setFromDate] = useState("2026-11-01");
  const [toDate, setToDate] = useState("2026-12-31");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const reportSummary = useMemo(() => {
    const valid = new Set(["dibayar", "diproses", "siap_diambil", "selesai"]);
    let totalOmzet = 0;
    let totalPos = 0;
    let totalOnline = 0;

    for (const o of orders) {
      if (!valid.has(o.status)) continue;
      const dStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
      }).format(new Date(o.created_at));
      if (fromDate && dStr < fromDate) continue;
      if (toDate && dStr > toDate) continue;

      totalOmzet += o.total_amount;
      if (o.channel === "pos") totalPos += o.total_amount;
      else totalOnline += o.total_amount;
    }
    return { totalOmzet, totalPos, totalOnline };
  }, [orders, fromDate, toDate]);

  async function handleDistributeShu(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const pool = Math.max(0, parseInt(poolAmount, 10) || 0);
      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "calculate_and_distribute_shu",
        {
          p_fiscal_year: fiscalYear,
          p_total_pool: pool,
        }
      );
      if (error) {
        setErr(error.message);
        return;
      }

      const { data: rows } = await supabase
        .from("shu_distributions")
        .select(
          "id, user_id, member_total_transactions, share_ratio, shu_amount, profiles:user_id(full_name, member_code)"
        )
        .eq("fiscal_year", fiscalYear)
        .order("shu_amount", { ascending: false });

      if (rows) {
        setDistributions(
          rows.map((r: Record<string, unknown>) => {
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
          })
        );
      }
      setMsg(
        `SHU Tahun Buku ${fiscalYear} (${formatRupiah(
          pool
        )}) berhasil dibagikan kepada ${data?.members_count ?? 0} anggota aktif.`
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell activeNav="shu" adminName={adminName}>
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Kelola SHU &amp; Laporan Penjualan
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Distribusi Sisa Hasil Usaha (SHU) tahunan anggota dan rekapitulasi
            laporan penjualan.
          </p>
        </div>

        <form
          onSubmit={handleDistributeShu}
          className="flex flex-wrap items-end gap-gutter-sm"
        >
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Tahun Buku
            </span>
            <input
              type="number"
              min={2020}
              max={2035}
              value={fiscalYear}
              onChange={(e) => setFiscalYear(Number(e.target.value) || 2026)}
              className="w-24 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Dana SHU (Rp)
            </span>
            <input
              type="number"
              min={0}
              value={poolAmount}
              onChange={(e) => setPoolAmount(e.target.value)}
              className="w-40 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-md"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]">
              calculate
            </span>
            <span>{busy ? "Menghitung..." : "Hitung & Bagikan SHU"}</span>
          </button>
        </form>
      </header>

      {err ? (
        <div
          role="alert"
          className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
        >
          {err}
        </div>
      ) : null}

      {msg ? (
        <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
          {msg}
        </div>
      ) : null}

      {/* Member SHU Distribution Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-title text-title-md text-light-on-surface">
            Distribusi SHU Anggota (Tahun Buku {fiscalYear})
          </h2>
          <span className="font-title text-title-sm text-light-primary tabular-nums">
            Dana SHU: {formatRupiah(Number(poolAmount) || 0)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Anggota
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Total Transaksi
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Porsi
                </th>
                <th className="px-gutter-lg py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Estimasi SHU
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {distributions.map((row) => (
                <tr key={row.id}>
                  <td className="px-gutter-lg py-gutter-md">
                    <span className="font-title text-title-sm text-light-on-surface block">
                      {row.full_name}
                    </span>
                    <span className="font-mono text-mono-md text-light-on-surface-variant">
                      {row.member_code}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right font-body text-body-md tabular-nums">
                    {formatRupiah(row.member_total_transactions)}
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    {(row.share_ratio * 100).toFixed(1)}%
                  </td>
                  <td className="px-gutter-lg py-gutter-md text-right font-title text-title-sm text-light-primary tabular-nums">
                    {formatRupiah(row.shu_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sales Report Section */}
      <section
        id="laporan"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Laporan Penjualan
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Filter rentang tanggal untuk mengunduh rekap penjualan koperasi
              dalam format CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Dari Tanggal
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Sampai Tanggal
              </span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface"
              />
            </label>
            <a
              href={`/api/admin/reports/export?from=${encodeURIComponent(
                fromDate
              )}&to=${encodeURIComponent(toDate)}`}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand font-label text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]">
                download
              </span>
              <span>Export Laporan</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg">
          <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
            <span className="font-label text-label-md text-light-on-surface-variant block">
              Total Omzet Periode Ini
            </span>
            <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {formatRupiah(reportSummary.totalOmzet)}
            </span>
          </div>
          <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
            <span className="font-label text-label-md text-light-on-surface-variant block">
              Transaksi POS Kasir
            </span>
            <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {formatRupiah(reportSummary.totalPos)}
            </span>
          </div>
          <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
            <span className="font-label text-label-md text-light-on-surface-variant block">
              Transaksi Toko Daring
            </span>
            <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
              {formatRupiah(reportSummary.totalOnline)}
            </span>
          </div>
        </div>
      </section>
    </AdminShell>
  );
}
