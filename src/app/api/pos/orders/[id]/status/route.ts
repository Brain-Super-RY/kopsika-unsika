/**
 * PATCH /api/pos/orders/[id]/status
 * Mengubah status pesanan (`dibayar`, `diproses`, `siap_diambil`, `selesai`,
 * `dibatalkan`) oleh kasir/admin aktif via RPC `update_order_status`.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

const VALID_NEXT_STATUSES = new Set([
  "dibayar",
  "diproses",
  "siap_diambil",
  "selesai",
  "dibatalkan",
]);

export async function PATCH(
  request: NextRequest,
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
      { error: "Hanya kasir atau admin aktif yang dapat mengubah status." },
      { status: 403 }
    );
  }

  let body: { status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const nextStatus =
    typeof body.status === "string" ? body.status.trim() : "";
  if (!VALID_NEXT_STATUSES.has(nextStatus)) {
    return NextResponse.json(
      { error: "Status tujuan tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.rpc("advance_order_status", {
    p_order_id: id,
    p_new_status: nextStatus,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: isConflictMessage(error.message) ? 409 : 400 }
    );
  }

  return NextResponse.json({ ok: true, result: data });
}
