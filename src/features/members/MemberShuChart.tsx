/**
 * Komponen visualisasi grafik riwayat estimasi SHU per tahun buku pada Portal Anggota.
 */
import React from "react";
import {
  formatCompactRupiah,
  formatRupiah,
  getCurrentWibYear,
} from "@/lib/utils";

export interface ShuHistoryRow {
  fiscal_year: number;
  shu_amount: number;
}

export function MemberShuChart({
  shuHistory,
}: {
  shuHistory: ShuHistoryRow[];
}) {
  const currentYear = Math.max(
    getCurrentWibYear(),
    ...shuHistory.map((s) => s.fiscal_year)
  );
  const years = [
    currentYear - 3,
    currentYear - 2,
    currentYear - 1,
    currentYear,
  ];
  const currentYearShu =
    shuHistory.find((s) => s.fiscal_year === currentYear)?.shu_amount ?? 0;
  const maxShu = Math.max(1, ...shuHistory.map((s) => s.shu_amount));

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-start justify-between gap-gutter-sm">
        <div>
          <span className="font-label text-label-md text-light-on-surface-variant">
            Estimasi SHU Tahun {currentYear}
          </span>
          <p className="font-headline text-headline-md text-light-primary tabular-nums mt-0.5">
            {formatRupiah(currentYearShu)}
          </p>
        </div>
        <span className="inline-flex px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          Tahun Buku {currentYear}
        </span>
      </div>

      <div className="pt-gutter-sm">
        <div className="grid grid-cols-4 gap-gutter-md items-end h-32 pt-gutter-md border-b border-light-outline-variant">
          {years.map((year) => {
            const row = shuHistory.find((s) => s.fiscal_year === year);
            const amount = row?.shu_amount ?? 0;
            const pct =
              amount > 0
                ? Math.max(16, Math.round((amount / maxShu) * 92))
                : 12;
            const isCurrent = year === currentYear;
            return (
              <div
                key={year}
                className="flex flex-col items-center gap-1 h-full justify-end"
              >
                <span
                  className={`font-label text-label-sm tabular-nums ${
                    isCurrent
                      ? "text-light-primary"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  {formatCompactRupiah(amount)}
                </span>
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-8 rounded-t ${
                    isCurrent
                      ? "bg-light-primary"
                      : "bg-light-secondary-container"
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-4 gap-gutter-md text-center pt-1">
          {years.map((year) => (
            <span
              key={year}
              className={`font-label text-label-sm tabular-nums ${
                year === currentYear
                  ? "text-light-primary"
                  : "text-light-on-surface-variant"
              }`}
            >
              {year === currentYear ? `${year}*` : year}
            </span>
          ))}
        </div>
      </div>

      <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low rounded-lg p-gutter-sm">
        *Catatan: Nilai di atas dihitung proporsional berdasarkan akumulasi
        transaksi lunas Anda hingga saat ini dan ditetapkan pada Rapat Anggota
        Tahunan (RAT).
      </p>
    </section>
  );
}
