/**
 * Utilitas antrean transaksi POS offline di `localStorage` dengan deduplikasi
 * berbasis `idempotency_key` serta kalkulator kembalian tunai.
 */
import type { QueuedPosOrder } from "./types.ts";

export const POS_QUEUE_KEY = "kopsika_pos_offline_queue_v1";
export const POS_PAPER_WIDTH_KEY = "kopsika_pos_paper_width_v1";

/** Prepends a queued offline POS order while deduplicating by idempotency_key. */
export function addQueuedPosOrder(
  queue: QueuedPosOrder[],
  order: QueuedPosOrder
): QueuedPosOrder[] {
  const exists = queue.some(
    (entry) => entry.idempotency_key === order.idempotency_key
  );
  if (exists) return queue;
  return [order, ...queue];
}

/** Removes a queued order once synced or discarded by the cashier. */
export function removeQueuedPosOrder(
  queue: QueuedPosOrder[],
  idempotencyKey: string
): QueuedPosOrder[] {
  return queue.filter((entry) => entry.idempotency_key !== idempotencyKey);
}

/** Marks a queued POS order as failed with incremented attempt counter and error text. */
export function markQueuedPosOrderFailed(
  queue: QueuedPosOrder[],
  idempotencyKey: string,
  errorMessage: string
): QueuedPosOrder[] {
  return queue.map((entry) =>
    entry.idempotency_key === idempotencyKey
      ? {
          ...entry,
          attempts: entry.attempts + 1,
          status: "failed",
          last_error: errorMessage,
        }
      : entry
  );
}

/** Computes whether cash received covers totalAmount and the non-negative change. */
export function calculateCashChange(
  totalAmount: number,
  cashReceived: number | null | undefined
): { sufficient: boolean; change: number } {
  if (cashReceived === null || cashReceived === undefined) {
    return { sufficient: true, change: 0 };
  }
  if (!Number.isFinite(cashReceived) || cashReceived < 0 || totalAmount < 0) {
    return { sufficient: false, change: 0 };
  }
  if (cashReceived === 0) {
    return { sufficient: true, change: 0 };
  }
  if (cashReceived < totalAmount) {
    return { sufficient: false, change: totalAmount - cashReceived };
  }
  return { sufficient: true, change: cashReceived - totalAmount };
}

export function readPosQueue(): QueuedPosOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(POS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedPosOrder[]) : [];
  } catch {
    return [];
  }
}

export function writePosQueue(queue: QueuedPosOrder[]): void {
  if (typeof window === "undefined") return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(POS_QUEUE_KEY);
      return;
    }
    window.localStorage.setItem(POS_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore quota/storage errors so POS flow never throws
  }
}
