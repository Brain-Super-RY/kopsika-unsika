/**
 * Definisi interface TypeScript khusus modul POS (PosCartLine, MemberCandidate, PosOrderRecord, QueuedPosOrder).
 */
import type { OrderStatus, Product } from "@/lib/constants";

export interface PosLineItem {
  product: Product;
  quantity: number;
}

export interface FoundMember {
  id: string;
  full_name: string;
  member_code: string;
}

export type ReceiptPaperWidth = "58mm" | "80mm";

export interface PreorderQueueItem {
  id: string;
  order_code: string;
  status: OrderStatus;
  payment_method: string;
  total_amount: number;
  pickup_note: string | null;
  created_at: string;
  customer_name: string;
  customer_code: string | null;
  items: Array<{
    id: string;
    product_name: string;
    quantity: number;
    variant_label: string | null;
    is_preorder: boolean;
  }>;
}

export interface ReceiptData {
  order_code: string;
  created_at: string;
  payment_method: string;
  total_amount: number;
  points_earned: number;
  member_name: string | null;
  member_code: string | null;
  cashier_name?: string | null;
  cash_received?: number | null;
  cash_change?: number | null;
  is_offline_receipt?: boolean;
  items: Array<{
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
}

export interface QueuedPosOrder {
  id: string;
  idempotency_key: string;
  created_at: string;
  payment_method: "Tunai" | "QRIS";
  member_lookup: string | null;
  member_name: string | null;
  total_amount: number;
  cash_received: number | null;
  items: Array<{
    product_id: string;
    name: string;
    quantity: number;
    unit_price: number;
  }>;
  attempts: number;
  status: "pending" | "failed";
  last_error: string | null;
}
