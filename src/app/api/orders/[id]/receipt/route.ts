/**
 * GET /api/orders/[id]/receipt
 * Menghasilkan dan mengunduh struk bukti pesanan PDF A4 (`application/pdf`).
 * Hanya dapat diakses pemilik pesanan, kasir, atau admin.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { generateOrderReceiptPdf } from "@/lib/pdfReport";
import { isValidUuid } from "@/lib/server-validation";

function formatDateTimeWib(value: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "ID pesanan tidak valid." },
      { status: 400 }
    );
  }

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

  const [{ data: profile }, { data: order, error }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("orders")
      .select(
        "id, order_code, user_id, channel, status, payment_method, subtotal, total_amount, pickup_note, points_earned, paid_at, created_at, order_items(product_name, variant_label, quantity, unit_price, subtotal), profiles:user_id(full_name, member_code)"
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (!profile?.is_active) {
    return NextResponse.json(
      { error: "Akun Anda sedang dinonaktifkan." },
      { status: 403 }
    );
  }

  if (error || !order) {
    return NextResponse.json(
      { error: "Pesanan tidak ditemukan." },
      { status: 404 }
    );
  }

  const isStaff = profile.role === "kasir" || profile.role === "admin";
  if (order.user_id !== user.id && !isStaff) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses ke bukti pesanan ini." },
      { status: 403 }
    );
  }

  const buyerProfile = order.profiles as
    | { full_name?: string; member_code?: string }
    | null;
  const rawItems = Array.isArray(order.order_items) ? order.order_items : [];
  const statusKey = order.status as OrderStatus;

  const pdfBytes = generateOrderReceiptPdf({
    orderCode: String(order.order_code),
    createdAt: formatDateTimeWib(String(order.created_at)),
    paidAt: order.paid_at ? formatDateTimeWib(String(order.paid_at)) : null,
    statusLabel: ORDER_STATUS_META[statusKey]?.label ?? String(order.status),
    paymentMethod: String(order.payment_method),
    channelLabel: order.channel === "pos" ? "Kasir POS" : "Toko Daring",
    customerName: buyerProfile?.full_name || "Pelanggan Umum",
    memberCode: buyerProfile?.member_code || null,
    pickupNote: order.pickup_note ? String(order.pickup_note) : null,
    subtotal: Number(order.subtotal ?? order.total_amount),
    totalAmount: Number(order.total_amount),
    pointsEarned: Number(order.points_earned ?? 0),
    items: rawItems.map((item: Record<string, unknown>) => ({
      productName: String(item.product_name ?? "Produk Kopsika"),
      variantLabel: item.variant_label ? String(item.variant_label) : null,
      quantity: Number(item.quantity ?? 1),
      unitPrice: Number(item.unit_price ?? 0),
      subtotal: Number(item.subtotal ?? 0),
    })),
  });

  const safeCode = String(order.order_code).replace(/[^A-Za-z0-9_-]/g, "");

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="bukti-pesanan-${safeCode}.pdf"`,
    },
  });
}
