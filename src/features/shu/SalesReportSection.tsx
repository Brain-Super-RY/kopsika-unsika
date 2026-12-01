"use client";

/**
 * Bagian filter rentang tanggal dan tombol unduh rekap laporan penjualan dalam format CSV atau PDF.
 */
import React from "react";
import { formatRupiah } from "@/lib/utils";

export function SalesReportSection({
  fromDate,
  toDate,
  summary,
  onFromDateChange,
  onToDateChange,
}: {
  fromDate: string;
  toDate: string;
  summary: { totalOmzet: number; totalPos: number; totalOnline: number };
  onFromDateChange: (v: string) => void;
  onToDateChange: (v: string) => void;
}) {
  return (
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
            dalam format CSV atau PDF.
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
              onChange={(e) => onFromDateChange(e.target.value)}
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
              onChange={(e) => onToDateChange(e.target.value)}
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface"
            />
          </label>
          <a
            href={`/api/admin/reports/export?from=${encodeURIComponent(
              fromDate
            )}&to=${encodeURIComponent(toDate)}&format=csv`}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]">
              table_view
            </span>
            <span>Export CSV</span>
          </a>
          <a
            href={`/api/admin/reports/export?from=${encodeURIComponent(
              fromDate
            )}&to=${encodeURIComponent(toDate)}&format=pdf`}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]">
              picture_as_pdf
            </span>
            <span>Export PDF</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg">
        <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Total Omzet Periode Ini
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {formatRupiah(summary.totalOmzet)}
          </span>
        </div>
        <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Transaksi POS Kasir
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {formatRupiah(summary.totalPos)}
          </span>
        </div>
        <div className="rounded-lg bg-light-surface-container-low p-gutter-md">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Transaksi Toko Daring
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {formatRupiah(summary.totalOnline)}
          </span>
        </div>
      </div>
    </section>
  );
}
