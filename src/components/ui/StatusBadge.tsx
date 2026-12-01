/**
 * Komponen badge status reusable (menunggu pembayaran, dibayar, diproses, siap diambil, selesai, dibatalkan, stok menipis).
 */
import React from "react";

export type BadgeTone = "success" | "warning" | "error" | "gold" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-light-error-container text-light-on-error-container",
  gold: "bg-light-primary-container text-light-on-primary-container",
  neutral: "bg-light-surface-container text-light-on-surface-variant",
};

export function StatusBadge({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${TONE_CLASSES[tone]}`}
    >
      {icon ? (
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{label}</span>
    </span>
  );
}
