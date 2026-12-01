/**
 * Tabel rincian pembagian estimasi SHU proporsional per anggota (total transaksi, porsi %, nominal SHU).
 */
import React from "react";
import { formatRupiah } from "@/lib/utils";

export interface ShuDistRow {
  id: string;
  user_id: string;
  full_name: string;
  member_code: string;
  member_total_transactions: number;
  share_ratio: number;
  shu_amount: number;
}

export function ShuDistributionTable({
  fiscalYear,
  poolAmount,
  distributions,
}: {
  fiscalYear: number;
  poolAmount: number;
  distributions: ShuDistRow[];
}) {
  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
      <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-title text-title-md text-light-on-surface">
          Distribusi SHU Anggota (Tahun Buku {fiscalYear})
        </h2>
        <span className="font-title text-title-sm text-light-primary tabular-nums">
          Dana SHU: {formatRupiah(poolAmount)}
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
  );
}
