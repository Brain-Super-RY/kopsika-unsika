/**
 * POST /api/orders/[id]/cancel
 * Pembatalan pesanan mandiri oleh pembeli selama status masih `menunggu_pembayaran`
 * atau `dibayar`; mengembalikan stok dan mencatat log via RPC `cancel_own_order`.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

export async function POST(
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

  const { data, error } = await supabase.rpc("cancel_own_order", {
    p_order_id: id,
  });

  if (error) {
    const status = /tidak memiliki akses/i.test(error.message)
      ? 403
      : isConflictMessage(error.message)
      ? 409
      : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ ok: true, result: data });
}
