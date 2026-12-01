/**
 * POST /api/orders
 * Membuat pesanan toko daring secara atomik via RPC `create_online_order`
 * (mengunci stok `FOR UPDATE` dan menghitung harga resmi di DB), lalu
 * membuat transaksi QRIS / Invoice pada Xendit (mode Sandbox jika aktif).
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createAdminClient,
  isAdminClientConfigured,
} from "@/lib/supabase/admin";
import {
  createXenditInvoice,
  createXenditQrCode,
  isXenditConfigured,
} from "@/features/payments/xendit";
import {
  formatPoliteCheckoutError,
  isConflictMessage,
  validateOrderItems,
} from "@/lib/server-validation";

const VALID_ONLINE_METHODS = new Set([
  "QRIS",
  "GoPay",
  "OVO",
  "DANA",
  "ShopeePay",
]);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan untuk membuat pesanan." },
      { status: 401 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active) {
    return NextResponse.json(
      { error: "Akun Anda sedang dinonaktifkan." },
      { status: 403 }
    );
  }

  let body: {
    items?: unknown;
    payment_method?: unknown;
    pickup_note?: unknown;
    idempotency_key?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const paymentMethod =
    typeof body.payment_method === "string" ? body.payment_method.trim() : "";
  if (!VALID_ONLINE_METHODS.has(paymentMethod)) {
    return NextResponse.json(
      { error: "Metode pembayaran online tidak valid." },
      { status: 400 }
    );
  }

  const parsedItems = validateOrderItems(body.items);
  if (!parsedItems.ok) {
    return NextResponse.json({ error: parsedItems.error }, { status: 400 });
  }

  let pickupNote: string | null = null;
  if (body.pickup_note !== undefined && body.pickup_note !== null) {
    if (typeof body.pickup_note !== "string") {
      return NextResponse.json(
        { error: "Catatan pengambilan tidak valid." },
        { status: 400 }
      );
    }
    const trimmed = body.pickup_note.trim();
    if (trimmed.length > 300) {
      return NextResponse.json(
        { error: "Catatan pengambilan maksimal 300 karakter." },
        { status: 400 }
      );
    }
    pickupNote = trimmed || null;
  }

  let idemKey: string | null = null;
  if (body.idempotency_key !== undefined && body.idempotency_key !== null) {
    if (typeof body.idempotency_key !== "string") {
      return NextResponse.json(
        { error: "Idempotency key tidak valid." },
        { status: 400 }
      );
    }
    const trimmed = body.idempotency_key.trim();
    if (trimmed.length > 128) {
      return NextResponse.json(
        { error: "Idempotency key terlalu panjang." },
        { status: 400 }
      );
    }
    idemKey = trimmed || null;
  }

  const { data, error } = await supabase.rpc("create_online_order", {
    p_items: parsedItems.items,
    p_payment_method: paymentMethod,
    p_pickup_note: pickupNote,
    p_idempotency_key: idemKey,
  });

  if (error || !data?.order_id) {
    const rawMsg =
      error?.message || "Gagal membuat pesanan. Silakan periksa stok produk.";
    const isConflict = isConflictMessage(rawMsg);
    return NextResponse.json(
      { error: formatPoliteCheckoutError(rawMsg) },
      { status: isConflict ? 409 : 400 }
    );
  }

  let invoiceUrl: string | null = null;
  let qrString: string | null = null;
  let paymentProvider: "xendit_qris" | "xendit" | "simulation" = "simulation";

  if (
    isXenditConfigured() &&
    !data.idempotent &&
    typeof data.total_amount === "number"
  ) {
    const preferNativeQris =
      paymentMethod === "QRIS" || paymentMethod === "GoPay";

    if (preferNativeQris) {
      try {
        const qr = await createXenditQrCode({
          orderId: data.order_id,
          totalAmount: data.total_amount,
        });
        qrString = qr.qr_string;
        paymentProvider = "xendit_qris";

        if (isAdminClientConfigured()) {
          const admin = createAdminClient();
          await admin
            .from("payments")
            .update({
              provider: "xendit_qris",
              gateway_ref: qr.id,
              qr_string: qr.qr_string,
              invoice_url: null,
            })
            .eq("order_id", data.order_id)
            .eq("status", "pending");
        }
      } catch (qrErr) {
        console.warn(
          "[orders] Xendit QRIS native fallback ke invoice:",
          qrErr instanceof Error ? qrErr.message : qrErr
        );
      }
    }

    if (paymentProvider === "simulation") {
      try {
        const invoice = await createXenditInvoice({
          orderId: data.order_id,
          orderCode: String(data.order_code || data.order_id),
          totalAmount: data.total_amount,
          paymentMethod,
          payerEmail: user.email,
          origin: request.nextUrl.origin,
        });
        invoiceUrl = invoice.invoice_url;
        paymentProvider = "xendit";

        if (isAdminClientConfigured()) {
          const admin = createAdminClient();
          await admin
            .from("payments")
            .update({
              provider: "xendit",
              gateway_ref: invoice.id,
              invoice_url: invoice.invoice_url,
            })
            .eq("order_id", data.order_id)
            .eq("status", "pending");
        }
      } catch (gatewayErr) {
        console.warn(
          "[orders] Xendit invoice fallback ke simulasi:",
          gatewayErr instanceof Error ? gatewayErr.message : gatewayErr
        );
      }
    }
  } else if (data.idempotent) {
    const { data: existingPay } = await supabase
      .from("payments")
      .select("provider, invoice_url, qr_string")
      .eq("order_id", data.order_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingPay) {
      invoiceUrl = existingPay.invoice_url ?? null;
      qrString = existingPay.qr_string ?? null;
      paymentProvider =
        existingPay.provider === "xendit_qris"
          ? "xendit_qris"
          : existingPay.provider === "xendit"
          ? "xendit"
          : "simulation";
    }
  }

  return NextResponse.json(
    {
      ...data,
      invoice_url: invoiceUrl,
      qr_string: qrString,
      payment_provider: paymentProvider,
    },
    { status: data.idempotent ? 200 : 201 }
  );
}
