/**
 * Middleware / Proxy Next.js untuk menjaga sesi Supabase Auth tetap segar
 * dan menegakkan proteksi rute berbasis peran (`kasir`, `admin`) serta
 * mewajibkan login pada halaman terproteksi (`/keranjang`, `/pesanan`, `/akun`).
 */
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options?: CookieOptions;
        }>
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const needsKasir = pathname.startsWith("/kasir");
  const needsAdmin = pathname.startsWith("/admin");

  if (needsKasir || needsAdmin) {
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_active) {
      const target = request.nextUrl.clone();
      target.pathname = "/login";
      target.search = "";
      return NextResponse.redirect(target);
    }

    const role = profile.role ?? "anggota";

    if (needsAdmin && role !== "admin") {
      const target = request.nextUrl.clone();
      target.pathname = role === "kasir" ? "/kasir" : "/";
      target.search = "";
      return NextResponse.redirect(target);
    }

    if (needsKasir && role !== "kasir" && role !== "admin") {
      const target = request.nextUrl.clone();
      target.pathname = "/";
      target.search = "";
      return NextResponse.redirect(target);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
