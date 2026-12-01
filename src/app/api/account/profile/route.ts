/**
 * PATCH /api/account/profile
 * Memperbarui data profil mandiri pengguna (`full_name`, `nim`, `phone`)
 * tanpa mengizinkan perubahan `role`, `points_balance`, atau `is_active`.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validateProfileUpdate } from "@/lib/server-validation";

export async function PATCH(request: NextRequest) {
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

  const { data: existing } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!existing?.is_active) {
    return NextResponse.json(
      { error: "Akun Anda sedang dinonaktifkan." },
      { status: 403 }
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

  const parsed = validateProfileUpdate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name,
      nim: parsed.data.nim,
      phone: parsed.data.phone,
    })
    .eq("id", user.id)
    .select("*")
    .single();

  if (error || !profile) {
    return NextResponse.json(
      { error: error?.message || "Gagal memperbarui profil." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, profile });
}
