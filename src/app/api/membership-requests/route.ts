/**
 * POST /api/membership-requests
 * Mengajukan aktivasi keanggotaan koperasi bagi pengguna ber-role `pelanggan`
 * agar dapat ditinjau oleh admin menjadi `anggota` (via RPC `submit_membership_request`).
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  isConflictMessage,
  validateMembershipRequestInput,
} from "@/lib/server-validation";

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

  if (!profile?.is_active) {
    return NextResponse.json(
      { error: "Akun Anda sedang dinonaktifkan." },
      { status: 403 }
    );
  }

  if (profile.role !== "pelanggan") {
    return NextResponse.json(
      { error: "Akun Anda sudah memiliki status keanggotaan atau petugas." },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = validateMembershipRequestInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("submit_membership_request", {
    p_nim: parsed.data.nim,
    p_phone: parsed.data.phone,
    p_faculty: parsed.data.faculty,
    p_note: parsed.data.note,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: isConflictMessage(error.message) ? 409 : 400 }
    );
  }

  return NextResponse.json({ ok: true, result: data }, { status: 201 });
}
