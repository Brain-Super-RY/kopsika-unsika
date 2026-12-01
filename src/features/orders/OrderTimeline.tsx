/**
 * Komponen stepper timeline progres pesanan (Menunggu Pembayaran -> Dibayar -> Diproses -> Siap Diambil -> Selesai).
 */
import React from "react";
import {
  ORDER_STEP_RANK,
  ORDER_TIMELINE_STEPS,
  type OrderStatus,
} from "@/lib/constants";
import { formatTimeWib } from "@/lib/utils";

export function OrderTimeline({
  status,
  paidAt,
}: {
  status: OrderStatus;
  paidAt: string | null;
}) {
  if (status === "dibatalkan") return null;
  const currentRank = ORDER_STEP_RANK[status];

  return (
    <ol className="flex flex-col gap-gutter-md border-t border-light-outline-variant pt-gutter-md">
      {ORDER_TIMELINE_STEPS.map((step, idx) => {
        const stepRank = ORDER_STEP_RANK[step.key];
        const reached = currentRank >= stepRank;
        const isCurrent = currentRank === stepRank;

        return (
          <li key={step.key} className="flex items-start gap-gutter-md">
            <div className="flex flex-col items-center">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                  isCurrent
                    ? "bg-light-primary text-light-on-primary border-light-primary"
                    : reached
                    ? "bg-success-container text-on-success-container border-success"
                    : "bg-light-surface-container-low text-light-outline border-light-outline-variant"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {reached ? "check" : "schedule"}
                </span>
              </span>
              {idx < ORDER_TIMELINE_STEPS.length - 1 ? (
                <span
                  className={`w-0.5 h-6 mt-1 ${
                    reached ? "bg-success/40" : "bg-light-outline-variant"
                  }`}
                />
              ) : null}
            </div>
            <div className="pt-0.5">
              <p
                className={`font-title text-title-sm ${
                  reached
                    ? "text-light-on-surface"
                    : "text-light-on-surface-variant"
                }`}
              >
                {step.title}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {reached ? step.descDone : step.descPending}
                {step.key === "dibayar" && paidAt
                  ? ` • ${formatTimeWib(paidAt)}`
                  : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
