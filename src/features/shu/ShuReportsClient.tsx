"use client";

/**
 * Panel Admin SHU & Laporan (`/admin/shu`) untuk menghitung serta membagikan
 * estimasi SHU proporsional tahunan dan mengekspor rekap penjualan CSV/PDF.
 */
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, getDefaultReportDateRange } from "@/lib/utils";
import { SalesReportSection } from "./SalesReportSection";
import {
  ShuDistributionTable,
  type ShuDistRow,
} from "./ShuDistributionTable";

export type { ShuDistRow };

export interface SalesSummaryOrder {
  id: string;
  channel: "online" | "pos";
  status: string;
  total_amount: number;
  created_at: string;
}

export function ShuReportsClient({
  initialYear,
  initialPool,
  initialDistributions,
  orders,
  defaultFromDate,
  defaultToDate,
}: {
  initialYear: number;
  initialPool: number;
  initialDistributions: ShuDistRow[];
  orders: SalesSummaryOrder[];
  defaultFromDate?: string;
  defaultToDate?: string;
}) {
  const router = useRouter();
  const [fiscalYear, setFiscalYear] = useState(initialYear);
  const [poolAmount, setPoolAmount] = useState(String(initialPool));
  const [distributions, setDistributions] =
    useState<ShuDistRow[]>(initialDistributions);

  const fallbackRange = useMemo(() => getDefaultReportDateRange(), []);
  const [fromDate, setFromDate] = useState(
    defaultFromDate ?? fallbackRange.from
  );
  const [toDate, setToDate] = useState(defaultToDate ?? fallbackRange.to);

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
    <>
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
              onChange={(e) => setFiscalYear(Number(e.target.value) || initialYear)}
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

      <ShuDistributionTable
        fiscalYear={fiscalYear}
        poolAmount={Number(poolAmount) || 0}
        distributions={distributions}
      />

      <SalesReportSection
        fromDate={fromDate}
        toDate={toDate}
        summary={reportSummary}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
      />
    </>
  );
}
