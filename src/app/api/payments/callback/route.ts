import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

function matchesWebhookSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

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

  const { data: actor } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!actor?.is_active) {
    return NextResponse.json(
      { error: "Akun Anda sedang dinonaktifkan." },
      { status: 403 }
    );
  }

  let body: { order_id?: unknown; status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const orderId = body.order_id;
  const targetStatus =
    typeof body.status === "string" ? body.status.trim() : "";

  if (!isValidUuid(orderId) || !targetStatus) {
    return NextResponse.json(
      { error: "order_id (UUID) dan status wajib diisi." },
      { status: 400 }
    );
  }

  if (targetStatus === "paid") {
    // shortcut: campus simulation allows buyer self-confirm until PAYMENT_WEBHOOK_SECRET is configured for Midtrans/Xendit.
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (webhookSecret) {
      const isStaff = actor.role === "kasir" || actor.role === "admin";
      const validSecret = matchesWebhookSecret(
        request.headers.get("x-webhook-secret"),
        webhookSecret
      );
      if (!isStaff && !validSecret) {
        return NextResponse.json(
          { error: "Verifikasi webhook pembayaran diperlukan." },
          { status: 403 }
        );
      }
    }

    const { data, error } = await supabase.rpc("confirm_order_payment", {
      p_order_id: orderId,
    });
    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: isConflictMessage(error.message) ? 409 : 400 }
      );
    }
    if (data?.expired === true || data?.status === "dibatalkan") {
      return NextResponse.json(
        {
          error:
            "Batas waktu pembayaran habis. Pesanan dibatalkan dan stok dikembalikan.",
          result: data,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, result: data });
  }

  if (targetStatus === "expired") {
    const { data, error } = await supabase.rpc("expire_unpaid_orders");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, expired_count: data });
  }

  return NextResponse.json(
    { error: "Status callback tidak didukung." },
    { status: 400 }
  );
}
