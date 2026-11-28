import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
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
    const msg =
      error?.message || "Gagal membuat pesanan. Silakan periksa stok produk.";
    return NextResponse.json(
      { error: msg },
      { status: isConflictMessage(msg) ? 409 : 400 }
    );
  }

  return NextResponse.json(data, { status: data.idempotent ? 200 : 201 });
}
