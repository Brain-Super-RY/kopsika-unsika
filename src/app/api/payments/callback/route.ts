/**
 * POST /api/payments/callback
 * Menangani dua jalur pembaruan status pembayaran:
 * 1) Webhook resmi Xendit (`x-callback-token` terverifikasi `timingSafeEqual`).
 * 2) Trigger simulasi Sandbox dari UI saat tombol konfirmasi/kedaluwarsa ditekan.
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createAdminClient,
  isAdminClientConfigured,
} from "@/lib/supabase/admin";
import {
  isXenditSandboxMode,
  parseXenditWebhookPayload,
  simulateXenditQrPayment,
  verifyXenditWebhookToken,
} from "@/features/payments/xendit";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

function matchesWebhookSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const raw = (await request.json()) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json(
        { error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }
    body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  // Path A: Xendit Server-to-Server Webhook (x-callback-token, qr.payment, or external_id)
  const xenditTokenHeader = request.headers.get("x-callback-token");
  const isXenditRequest =
    xenditTokenHeader !== null ||
    body.event === "qr.payment" ||
    ("external_id" in body && !("order_id" in body));

  if (isXenditRequest) {
    const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN?.trim();
    if (!expectedToken) {
      return NextResponse.json(
        { error: "XENDIT_WEBHOOK_TOKEN belum dikonfigurasi pada server." },
        { status: 503 }
      );
    }

    if (!verifyXenditWebhookToken(xenditTokenHeader, expectedToken)) {
      return NextResponse.json(
        { error: "Webhook verification token Xendit tidak valid." },
        { status: 401 }
      );
    }

    const parsed = parseXenditWebhookPayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (!isAdminClientConfigured()) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi untuk webhook." },
        { status: 503 }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("webhook_handle_order_payment", {
      p_order_id: parsed.orderId,
      p_status: parsed.status,
      p_gateway_ref: parsed.gatewayRef,
    });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: isConflictMessage(error.message) ? 409 : 400 }
      );
    }

    return NextResponse.json({ ok: true, provider: "xendit", result: data });
  }

  // Path B: Authenticated Simulation / Staff Confirmation / Expiry Sweep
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

    if (isXenditSandboxMode() && isAdminClientConfigured()) {
      try {
        const admin = createAdminClient();
        const [{ data: orderRow }, { data: payRow }] = await Promise.all([
          admin
            .from("orders")
            .select("total_amount, status")
            .eq("id", orderId)
            .maybeSingle(),
          admin
            .from("payments")
            .select("provider, gateway_ref, status")
            .eq("order_id", orderId)
            .eq("status", "pending")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (
          orderRow?.status === "menunggu_pembayaran" &&
          payRow?.provider === "xendit_qris" &&
          typeof payRow.gateway_ref === "string" &&
          payRow.gateway_ref.startsWith("qr_")
        ) {
          await simulateXenditQrPayment(
            payRow.gateway_ref,
            Number(orderRow.total_amount)
          );
        }
      } catch (simErr) {
        console.warn(
          "[payments/callback] Simulasi QRIS Xendit dilewati:",
          simErr instanceof Error ? simErr.message : simErr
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
