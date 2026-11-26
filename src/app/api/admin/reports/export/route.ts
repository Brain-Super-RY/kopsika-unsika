import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateSalesCsv, ORDER_STATUS_META, type OrderStatus } from "@/lib/kopsika";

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
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat mengunduh laporan." },
      { status: 403 }
    );
  }

  const fromParam = request.nextUrl.searchParams.get("from") || "";
  const toParam = request.nextUrl.searchParams.get("to") || "";

  let query = supabase
    .from("orders")
    .select(
      "order_code, created_at, channel, payment_method, total_amount, status, profiles:user_id(full_name)"
    )
    .order("created_at", { ascending: false });

  if (/^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
    query = query.gte("created_at", `${fromParam}T00:00:00+07:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    query = query.lte("created_at", `${toParam}T23:59:59+07:00`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const csvRows = (data ?? []).map((row: Record<string, unknown>) => {
    const prof = row.profiles as { full_name?: string } | null;
    const st = row.status as OrderStatus;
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
      totalAmount: Number(row.total_amount),
      status: ORDER_STATUS_META[st]?.label || String(row.status),
    };
  });

  const csv = generateSalesCsv(csvRows);
  const filename = `laporan-penjualan-kopsika-${fromParam || "all"}-${
    toParam || "now"
  }.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
