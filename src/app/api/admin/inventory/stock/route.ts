/**
 * POST /api/admin/inventory/stock
 * Menyesuaikan stok produk (`restock` / `adjustment`) oleh admin dengan
 * optimistic locking (`expected_stock` -> HTTP 409 jika stok sudah berubah).
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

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

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin aktif yang dapat mengubah stok produk." },
      { status: 403 }
    );
  }

  let body: {
    product_id?: unknown;
    new_stock?: unknown;
    new_min_stock?: unknown;
    expected_stock?: unknown;
    note?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  if (!isValidUuid(body.product_id)) {
    return NextResponse.json(
      { error: "product_id tidak valid." },
      { status: 400 }
    );
  }

  const newStock = body.new_stock;
  const newMinStock = body.new_min_stock;
  if (
    typeof newStock !== "number" ||
    !Number.isInteger(newStock) ||
    newStock < 0 ||
    typeof newMinStock !== "number" ||
    !Number.isInteger(newMinStock) ||
    newMinStock < 0
  ) {
    return NextResponse.json(
      { error: "Stok dan stok minimum harus bilangan bulat >= 0." },
      { status: 400 }
    );
  }

  let expectedStock: number | null = null;
  if (body.expected_stock !== undefined && body.expected_stock !== null) {
    if (
      typeof body.expected_stock !== "number" ||
      !Number.isInteger(body.expected_stock) ||
      body.expected_stock < 0
    ) {
      return NextResponse.json(
        { error: "expected_stock tidak valid." },
        { status: 400 }
      );
    }
    expectedStock = body.expected_stock;
  }

  let note: string | null = null;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== "string") {
      return NextResponse.json(
        { error: "Catatan mutasi tidak valid." },
        { status: 400 }
      );
    }
    const trimmed = body.note.trim();
    if (trimmed.length > 200) {
      return NextResponse.json(
        { error: "Catatan mutasi maksimal 200 karakter." },
        { status: 400 }
      );
    }
    note = trimmed || null;
  }

  const { data, error } = await supabase.rpc("admin_adjust_stock", {
    p_product_id: body.product_id.trim(),
    p_new_stock: newStock,
    p_new_min_stock: newMinStock,
    p_expected_stock: expectedStock,
    p_note: note,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message.replace(/^CONFLICT_STALE_STOCK:\s*/, "") },
      { status: isConflictMessage(error.message) ? 409 : 400 }
    );
  }

  return NextResponse.json({ ok: true, result: data });
}
