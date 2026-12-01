/**
 * POST /api/pos/orders
 * Mencatat transaksi kasir gerai (POS) dengan metode Tunai/QRIS melalui RPC
 * `create_pos_order` yang mengunci stok secara atomik dan memberi poin jika
 * pembeli teridentifikasi sebagai anggota koperasi.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  formatPoliteCheckoutError,
  isConflictMessage,
  validateOrderItems,
} from "@/lib/server-validation";

const VALID_POS_METHODS = new Set(["Tunai", "QRIS"]);

export async function POST(request: NextRequest) {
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

  if (
    !profile?.is_active ||
    (profile.role !== "kasir" && profile.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Hanya kasir atau admin aktif yang dapat memproses POS." },
      { status: 403 }
    );
  }

  let body: {
    items?: unknown;
    payment_method?: unknown;
    member_lookup?: unknown;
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
  if (!VALID_POS_METHODS.has(paymentMethod)) {
    return NextResponse.json(
      { error: "Metode pembayaran POS harus Tunai atau QRIS." },
      { status: 400 }
    );
  }

  const parsedItems = validateOrderItems(body.items);
  if (!parsedItems.ok) {
    return NextResponse.json({ error: parsedItems.error }, { status: 400 });
  }

  let memberLookup: string | null = null;
  if (body.member_lookup !== undefined && body.member_lookup !== null) {
    if (typeof body.member_lookup !== "string") {
      return NextResponse.json(
        { error: "Format NIM / ID anggota tidak valid." },
        { status: 400 }
      );
    }
    const trimmed = body.member_lookup.trim();
    if (trimmed.length > 64) {
      return NextResponse.json(
        { error: "NIM / ID anggota terlalu panjang." },
        { status: 400 }
      );
    }
    memberLookup = trimmed || null;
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

  const { data, error } = await supabase.rpc("create_pos_order", {
    p_items: parsedItems.items.map(({ product_id, quantity }) => ({
      product_id,
      quantity,
    })),
    p_payment_method: paymentMethod,
    p_member_lookup: memberLookup,
    p_idempotency_key: idemKey,
  });

  if (error || !data?.order_code) {
    const rawMsg = error?.message || "Gagal menyelesaikan transaksi POS.";
    const isConflict = isConflictMessage(rawMsg);
    return NextResponse.json(
      { error: formatPoliteCheckoutError(rawMsg) },
      { status: isConflict ? 409 : 400 }
    );
  }

  return NextResponse.json(data, { status: data.idempotent ? 200 : 201 });
}
