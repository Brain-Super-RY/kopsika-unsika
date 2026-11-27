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
  items: Array<{
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
}
