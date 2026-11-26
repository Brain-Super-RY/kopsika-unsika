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
  member_code: string;
  role: UserRole;
  points_balance: number;
  is_active: boolean;
  created_at: string;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? "-Rp" : "Rp";
  const formatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${prefix}${formatted}`;
}

export function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    const jt = (amount / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${jt}jt`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}rb`;
  }
  return String(amount);
}

export function calculatePoints(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor(amount / 10000);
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

export function calculateProportionalShu(
  members: ShuInputMember[],
  totalPool: number
): ShuAllocationResult[] {
  const safePool = Math.max(0, Math.round(totalPool));
  const sanitized = members.map((m) => ({
    userId: m.userId,
    totalTransactions: Math.max(0, Math.round(m.totalTransactions)),
  }));

  const grandTotal = sanitized.reduce((acc, m) => acc + m.totalTransactions, 0);

  if (grandTotal <= 0 || safePool <= 0 || sanitized.length === 0) {
    return sanitized.map((m) => ({
      userId: m.userId,
      totalTransactions: m.totalTransactions,
      shareRatio: 0,
      shuAmount: 0,
    }));
  }

  const allocations = sanitized.map((m) => {
    const ratio = m.totalTransactions / grandTotal;
    return {
      userId: m.userId,
      totalTransactions: m.totalTransactions,
      shareRatio: Number(ratio.toFixed(6)),
      shuAmount: Math.floor(ratio * safePool),
    };
  });

  const allocatedSum = allocations.reduce((acc, a) => acc + a.shuAmount, 0);
  const remainder = safePool - allocatedSum;

  if (remainder > 0) {
    let topIdx = 0;
    for (let i = 1; i < allocations.length; i++) {
      if (
        allocations[i].totalTransactions >
        allocations[topIdx].totalTransactions
      ) {
        topIdx = i;
      }
    }
    allocations[topIdx].shuAmount += remainder;
  }

  return allocations;
}

export function getStockStatus(product: {
  stock: number;
  min_stock: number;
  is_preorder: boolean;
}): {
  label: string;
  tone: "preorder" | "habis" | "menipis" | "tersedia";
} {
  if (product.is_preorder) {
    return { label: "Pre-Order", tone: "preorder" };
  }
  if (product.stock <= 0) {
    return { label: "Stok Habis", tone: "habis" };
  }
  if (product.stock <= product.min_stock) {
    return { label: "Stok Menipis", tone: "menipis" };
  }
  return { label: "Stok Tersedia", tone: "tersedia" };
}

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

export interface SalesCsvRow {
  orderCode: string;
  createdAt: string;
  customerName: string;
  channel: string;
  paymentMethod: string;
  totalAmount: number;
  status: string;
}

function escapeCsvField(val: string | number): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateSalesCsv(rows: SalesCsvRow[]): string {
  const header = [
    "ID Transaksi",
    "Tanggal",
    "Pelanggan",
    "Kanal",
    "Metode Bayar",
    "Total (Rp)",
    "Status",
  ].join(",");

  const lines = rows.map((row) =>
    [
      row.orderCode,
      row.createdAt,
      row.customerName,
      row.channel,
      row.paymentMethod,
      row.totalAmount,
      row.status,
    ]
      .map(escapeCsvField)
      .join(",")
  );

  return "\uFEFF" + [header, ...lines].join("\r\n");
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export function formatTimeWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return (
    new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(d) + " WIB"
  );
}
