/**
 * Konstanta domain Kopsika (peran pengguna, kategori produk, status pesanan,
 * opsi kanal pembayaran, akun demo sandbox) beserta interface TypeScript inti.
 */
export type UserRole = "pelanggan" | "anggota" | "kasir" | "admin";
export type ProductCategory = "ATK" | "Merchandise" | "Kebutuhan Kuliah";
export type OrderStatus =
  | "menunggu_pembayaran"
  | "dibayar"
  | "diproses"
  | "siap_diambil"
  | "selesai"
  | "dibatalkan";
export type PaymentMethod =
  | "QRIS"
  | "GoPay"
  | "OVO"
  | "DANA"
  | "ShopeePay"
  | "Tunai";

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  category: ProductCategory;
  description: string;
  price: number;
  stock: number;
  min_stock: number;
  is_preorder: boolean;
  preorder_estimate: string | null;
  image_url: string | null;
  is_active: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  nim: string | null;
  phone?: string | null;
  member_code: string;
  role: UserRole;
  points_balance: number;
  is_active: boolean;
  created_at: string;
}

export type MembershipRequestStatus = "pending" | "approved" | "rejected";

export interface MembershipRequest {
  id: string;
  user_id: string;
  full_name: string;
  nim: string;
  phone: string | null;
  faculty: string | null;
  note: string | null;
  status: MembershipRequestStatus;
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export function isDemoLoginEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== "false";
}

export interface ShuInputMember {
  userId: string;
  totalTransactions: number;
}

export interface ShuAllocationResult {
  userId: string;
  totalTransactions: number;
  shareRatio: number;
  shuAmount: number;
}

export interface SalesCsvRow {
  orderCode: string;
  createdAt: string;
  customerName: string;
  channel: string;
  paymentMethod: string;
  totalAmount: number;
  status: string;
}

export const PRODUCT_CATEGORIES: Array<"Semua" | ProductCategory> = [
  "Semua",
  "ATK",
  "Merchandise",
  "Kebutuhan Kuliah",
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: "warning" | "success" | "gold" | "error" }
> = {
  menunggu_pembayaran: { label: "Menunggu Pembayaran", tone: "warning" },
  dibayar: { label: "Dibayar", tone: "success" },
  diproses: { label: "Diproses", tone: "warning" },
  siap_diambil: { label: "Siap Diambil", tone: "gold" },
  selesai: { label: "Selesai", tone: "success" },
  dibatalkan: { label: "Dibatalkan", tone: "error" },
};

export const ONLINE_PAYMENT_OPTIONS: Array<{
  id: Exclude<PaymentMethod, "Tunai">;
  label: string;
  sub: string;
  badge?: string;
}> = [
  {
    id: "QRIS",
    label: "QRIS",
    sub: "Scan semua e-wallet & m-banking",
    badge: "Instan",
  },
  { id: "GoPay", label: "GoPay", sub: "Bayar via aplikasi Gojek / GoPay" },
  { id: "OVO", label: "OVO", sub: "Bayar dengan saldo OVO Cash" },
  { id: "DANA", label: "DANA", sub: "Praktis langsung dari dompet DANA" },
  { id: "ShopeePay", label: "ShopeePay", sub: "Bayar lewat ShopeePay" },
];

export const DEMO_ACCOUNTS = [
  {
    label: "Pelanggan (Rina)",
    email: "rina.pelanggan@unsika.ac.id",
    roleHint: "Pelanggan",
  },
  {
    label: "Anggota (Siti)",
    email: "siti.anggota@unsika.ac.id",
    roleHint: "Anggota",
  },
  {
    label: "Kasir (Budi)",
    email: "budi.kasir@unsika.ac.id",
    roleHint: "Kasir POS",
  },
  {
    label: "Admin Pengurus",
    email: "admin@unsika.ac.id",
    roleHint: "Admin",
  },
] as const;

export const APPAREL_SIZES = ["Ukuran S", "Ukuran M", "Ukuran L", "Ukuran XL"];

export const ORDER_TIMELINE_STEPS: Array<{
  key: OrderStatus;
  title: string;
  descDone: string;
  descPending: string;
}> = [
  {
    key: "dibayar",
    title: "Dibayar",
    descDone: "Pembayaran terverifikasi oleh sistem Kopsika",
    descPending: "Menunggu penyelesaian pembayaran",
  },
  {
    key: "diproses",
    title: "Diproses",
    descDone: "Pesanan disiapkan oleh petugas Kopsika",
    descPending: "Menunggu petugas menyiapkan pesanan",
  },
  {
    key: "siap_diambil",
    title: "Siap Diambil",
    descDone: "Silakan ambil di Gerai Kopsika Gedung Rektorat",
    descPending: "Menunggu pesanan siap di gerai",
  },
  {
    key: "selesai",
    title: "Selesai",
    descDone: "Pesanan telah diterima oleh pembeli",
    descPending: "Menunggu konfirmasi serah terima",
  },
];

export const ORDER_STEP_RANK: Record<OrderStatus, number> = {
  menunggu_pembayaran: 0,
  dibayar: 1,
  diproses: 2,
  siap_diambil: 3,
  selesai: 4,
  dibatalkan: -1,
};
