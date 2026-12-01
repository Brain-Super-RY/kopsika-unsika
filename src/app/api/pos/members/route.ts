/**
 * GET /api/pos/members?q=...
 * Mencari anggota aktif berdasarkan NIM atau nomor anggota (`ANG-UNSIKA-...`)
 * untuk identifikasi pembeli di modul Kasir POS.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const MEMBER_QUERY_REGEX = /^[A-Za-z0-9._-]{2,64}$/;

export async function GET(request: NextRequest) {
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

  if (
    !actor?.is_active ||
    (actor.role !== "kasir" && actor.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Hanya kasir atau admin aktif yang dapat mencari anggota." },
      { status: 403 }
    );
  }

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (!MEMBER_QUERY_REGEX.test(q)) {
    return NextResponse.json(
      { error: "Format NIM atau kode anggota tidak valid." },
      { status: 400 }
    );
  }

  // Separate parameterized queries prevent PostgREST .or() filter injection.
  const { data: byCode } = await supabase
    .from("profiles")
    .select("id, full_name, member_code")
    .eq("is_active", true)
    .ilike("member_code", q)
    .limit(1)
    .maybeSingle();

  if (byCode) {
    return NextResponse.json({ member: byCode });
  }

  const { data: byNim } = await supabase
    .from("profiles")
    .select("id, full_name, member_code")
    .eq("is_active", true)
    .eq("nim", q)
    .limit(1)
    .maybeSingle();

  if (!byNim) {
    return NextResponse.json(
      { error: "Anggota tidak ditemukan untuk NIM / ID tersebut." },
      { status: 404 }
    );
  }

  return NextResponse.json({ member: byNim });
}
