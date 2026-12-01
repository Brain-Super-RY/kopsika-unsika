"use client";

/**
 * Modal admin untuk menambah atau mengoreksi poin loyalitas anggota beserta catatan alasan penyesuaian.
 */
import React from "react";
import type { Profile } from "@/lib/constants";

export function AdjustPointsModal({
  target,
  pointsDelta,
  pointsReason,
  busy,
  onPointsDeltaChange,
  onPointsReasonChange,
  onClose,
  onSubmit,
}: {
  target: Profile | null;
  pointsDelta: string;
  pointsReason: string;
  busy: boolean;
  onPointsDeltaChange: (v: string) => void;
  onPointsReasonChange: (v: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!target) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md"
      >
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Sesuaikan Poin Anggota
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          {target.full_name} ({target.member_code}) • Saldo:{" "}
          <strong>{target.points_balance} Poin</strong>
        </p>
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm">
            Perubahan Poin (gunakan minus untuk mengurangi)
          </span>
          <input
            type="number"
            required
            value={pointsDelta}
            onChange={(e) => onPointsDeltaChange(e.target.value)}
            className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm">Keterangan</span>
          <input
            type="text"
            required
            value={pointsReason}
            onChange={(e) => onPointsReasonChange(e.target.value)}
            className="rounded-lg border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
          />
        </label>
        <div className="flex justify-end gap-gutter-sm pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-xs rounded-lg border border-light-outline-variant font-label text-label-md"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-gutter-lg py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
          >
            {busy ? "Menyimpan..." : "Simpan Poin"}
          </button>
        </div>
      </form>
    </div>
  );
}
