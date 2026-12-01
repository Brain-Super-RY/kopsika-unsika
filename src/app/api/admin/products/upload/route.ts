/**
 * POST /api/admin/products/upload
 * Mengunggah foto produk ke Supabase Storage (`product-images`) oleh admin,
 * dengan validasi magic bytes gambar (JPEG/PNG/WebP) dan batas ukuran 2 MB.
 */
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { detectImageMime } from "@/lib/server-validation";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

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
      { error: "Hanya admin aktif yang dapat mengunggah foto produk." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Payload form-data tidak valid." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Berkas gambar wajib dipilih." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Ukuran foto maksimal 2 MB." },
      { status: 400 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageMime(bytes);
  if (!detected) {
    return NextResponse.json(
      { error: "Format foto tidak valid. Gunakan file JPG, PNG, atau WebP." },
      { status: 400 }
    );
  }

  const objectPath = `products/${Date.now()}-${randomUUID()}.${detected.ext}`;
  const { error: uploadErr } = await supabase.storage
    .from("product-images")
    .upload(objectPath, bytes, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("product-images").getPublicUrl(objectPath);

  return NextResponse.json(
    { ok: true, url: publicUrl, path: objectPath },
    { status: 201 }
  );
}
