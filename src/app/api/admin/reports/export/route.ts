/**
 * GET /api/admin/reports/export?from=...&to=...&format=csv|pdf
 * Mengekspor rekap penjualan periode tertentu ke CSV (UTF-8 BOM aman injeksi
 * formula) atau PDF multi-halaman khusus admin aktif.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateSalesCsv, ORDER_STATUS_META, type OrderStatus } from "@/lib/kopsika";
import { generateSalesPdf } from "@/lib/pdfReport";

const EXCLUDED_REVENUE_STATUSES = new Set(["menunggu_pembayaran", "dibatalkan"]);

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan." },
      { status: 401 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin aktif yang dapat mengunduh laporan." },
      { status: 403 }
    );
  }

  const fromParam = request.nextUrl.searchParams.get("from") || "";
  const toParam = request.nextUrl.searchParams.get("to") || "";
  const formatParam =
    request.nextUrl.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const safeFrom = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : "";
  const safeTo = /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : "";

  let query = supabase
    .from("orders")
    .select(
      "order_code, created_at, channel, payment_method, total_amount, status, profiles:user_id(full_name)"
    )
    .order("created_at", { ascending: false });

  if (safeFrom) {
    query = query.gte("created_at", `${safeFrom}T00:00:00+07:00`);
  }
  if (safeTo) {
    query = query.lte("created_at", `${safeTo}T23:59:59+07:00`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let totalOmzet = 0;
  let totalPos = 0;
  let totalOnline = 0;
  let verifiedCount = 0;

  const csvRows = (data ?? []).map((row: Record<string, unknown>) => {
    const prof = row.profiles as { full_name?: string } | null;
    const st = row.status as OrderStatus;
    const amount = Number(row.total_amount);

    if (!EXCLUDED_REVENUE_STATUSES.has(st)) {
      verifiedCount += 1;
      totalOmzet += amount;
      if (row.channel === "pos") totalPos += amount;
      else totalOnline += amount;
    }

    return {
      orderCode: String(row.order_code),
      createdAt: new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date(String(row.created_at))),
      customerName: prof?.full_name || "Pelanggan Umum",
      channel: row.channel === "pos" ? "Kasir POS" : "Toko Daring",
      paymentMethod: String(row.payment_method),
      totalAmount: amount,
      status: ORDER_STATUS_META[st]?.label || String(row.status),
    };
  });

  const baseName = `laporan-penjualan-kopsika-${safeFrom || "all"}-${
    safeTo || "now"
  }`;

  if (formatParam === "pdf") {
    const pdfBytes = generateSalesPdf(csvRows, {
      periodLabel: `${safeFrom || "Awal"} s.d. ${safeTo || "Sekarang"}`,
      generatedAt: new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date()),
      totalOmzet,
      totalPos,
      totalOnline,
      verifiedCount,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${baseName}.pdf"`,
      },
    });
  }

  const csv = generateSalesCsv(csvRows);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${baseName}.csv"`,
    },
  });
}
