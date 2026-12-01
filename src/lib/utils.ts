/**
 * Fungsi murni (pure functions) untuk format Rupiah, perhitungan poin
 * (1 poin per Rp10.000), pembagian SHU proporsional, generator CSV aman,
 * sanitasi URL, dan helper zona waktu WIB (Asia/Jakarta).
 */
import type {
  SalesCsvRow,
  ShuAllocationResult,
  ShuInputMember,
} from "./constants.ts";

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

function escapeCsvField(val: string | number): string {
  const raw = String(val ?? "");
  // Neutralize spreadsheet formula injection while keeping plain numeric columns unprefixed.
  const str = typeof val === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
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

export function isSafeNextPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\");
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("..") && !trimmed.includes("\\");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getInitials(fullName: string, fallback = "KP"): string {
  const initials = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return initials || fallback;
}

export function getCurrentWibYear(now: Date = new Date()): number {
  const yearStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(now);
  return Number(yearStr) || now.getFullYear();
}

export function getDefaultReportDateRange(now: Date = new Date()): {
  from: string;
  to: string;
} {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [yearStr, monthStr] = ymd.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${yearStr}-${monthStr}-01`,
    to: `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

const WIB_DAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function buildWibTrendDays(
  now: Date = new Date(),
  days = 7
): Array<{ key: string; label: string }> {
  const wibYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [y, m, d] = wibYmd.split("-").map(Number);
  const baseUtcMs = Date.UTC(y, m - 1, d);
  const safeDays = Math.max(1, days);

  return Array.from({ length: safeDays }, (_, idx) => {
    const offset = -(safeDays - 1 - idx);
    const dt = new Date(baseUtcMs + offset * 86_400_000);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return {
      key: `${yy}-${mm}-${dd}`,
      label: WIB_DAY_LABELS[dt.getUTCDay()],
    };
  });
}
