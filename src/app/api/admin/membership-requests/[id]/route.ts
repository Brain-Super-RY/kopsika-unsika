/**
 * PATCH /api/admin/membership-requests/[id]
 * Menyetujui atau menolak pengajuan aktivasi anggota oleh admin aktif melalui
 * RPC `review_membership_request` (otomatis upgrade role `pelanggan` ke `anggota`).
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isConflictMessage, isValidUuid } from "@/lib/server-validation";

const VALID_DECISIONS = new Set(["approved", "rejected"]);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "ID pengajuan tidak valid." },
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

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin aktif yang dapat memproses pengajuan anggota." },
      { status: 403 }
    );
  }

  let body: { decision?: unknown; admin_note?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const decision =
    typeof body.decision === "string" ? body.decision.trim() : "";
  if (!VALID_DECISIONS.has(decision)) {
    return NextResponse.json(
      { error: "Keputusan harus approved atau rejected." },
      { status: 400 }
    );
  }

  let adminNote: string | null = null;
  if (body.admin_note !== undefined && body.admin_note !== null) {
    if (typeof body.admin_note !== "string") {
      return NextResponse.json(
        { error: "Catatan admin tidak valid." },
        { status: 400 }
      );
    }
    const trimmed = body.admin_note.trim();
    if (trimmed.length > 300) {
      return NextResponse.json(
        { error: "Catatan admin maksimal 300 karakter." },
        { status: 400 }
      );
    }
    adminNote = trimmed || null;
  }

  const { data, error } = await supabase.rpc("review_membership_request", {
    p_request_id: id,
    p_decision: decision,
    p_admin_note: adminNote,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: isConflictMessage(error.message) ? 409 : 400 }
    );
  }

  return NextResponse.json({ ok: true, result: data });
}
