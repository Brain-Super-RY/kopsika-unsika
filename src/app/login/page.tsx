"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { KopsikaLogo } from "@/components/KopsikaLogo";

const DEMO_ACCOUNTS = [
  {
    label: "Pelanggan (Rina)",
    email: "rina.pelanggan@unsika.ac.id",
    roleHint: "Pelanggan",
  },
  {
    label: "Anggota (Siti)",
    email: "siti.anggota@unsika.ac.id",
    roleHint: "Anggota",
  },
  {
    label: "Kasir (Budi)",
    email: "budi.kasir@unsika.ac.id",
    roleHint: "Kasir POS",
  },
  {
    label: "Admin Pengurus",
    email: "admin@unsika.ac.id",
    roleHint: "Admin",
  },
] as const;

const SIGNUP_COOLDOWN_KEY = "kopsika_signup_cooldown_until";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";

  const [tab, setTab] = useState<"login" | "register">("login");
  const [showPass, setShowPass] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [fullName, setFullName] = useState("");
  const [nim, setNim] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function redirectByRole(userId: string) {
    const supabase = createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    const role = profile?.role ?? "anggota";
    if (nextPath && nextPath.startsWith("/")) {
      router.push(nextPath);
    } else if (role === "admin") {
      router.push("/admin");
    } else if (role === "kasir") {
      router.push("/kasir");
    } else {
      router.push("/");
    }
    router.refresh();
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        setErrorMsg(
          error?.message === "Invalid login credentials"
            ? "Email atau kata sandi salah. Silakan periksa kembali."
            : error?.message || "Gagal masuk ke akun."
        );
        return;
      }
      await redirectByRole(data.user.id);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = regEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg("Format alamat email tidak valid.");
      return;
    }

    if (regPassword.length < 6) {
      setErrorMsg("Kata sandi minimal 6 karakter.");
      return;
    }

    // Prevent rapid repeated signups that trigger Supabase email bounce / rate limits
    try {
      const until = Number(
        window.localStorage.getItem(SIGNUP_COOLDOWN_KEY) || "0"
      );
      if (until > Date.now()) {
        const waitSec = Math.ceil((until - Date.now()) / 1000);
        setErrorMsg(
          `Mohon tunggu ${waitSec} detik sebelum mendaftar lagi untuk menjaga kuota email server.`
        );
        return;
      }
    } catch {
      // Ignore storage read errors
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: regPassword,
        options: {
          data: {
            full_name: fullName.trim(),
            nim: nim.trim(),
          },
        },
      });
      if (error) {
        if (error.message.toLowerCase().includes("rate limit")) {
          setErrorMsg(
            "Batas pengiriman email verifikasi Supabase tercapai sementara. Silakan gunakan Akun Demo di tab Masuk."
          );
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      try {
        window.localStorage.setItem(
          SIGNUP_COOLDOWN_KEY,
          String(Date.now() + 60_000)
        );
      } catch {
        // Ignore storage write errors
      }

      if (data.session && data.user) {
        await redirectByRole(data.user.id);
        return;
      }
      setInfoMsg(
        "Akun terdaftar! Jika konfirmasi email aktif, cek kotak masuk email asli Anda untuk memverifikasi akun."
      );
      setTab("login");
      setEmail(cleanEmail);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setTab("login");
    setErrorMsg(null);
    setInfoMsg(null);
    setEmail(demoEmail);
    setPassword("Kopsika2026!");
  }

  return (
    <div className="min-h-screen flex flex-col justify-between max-w-md mx-auto px-gutter-lg py-gutter-xl bg-light-surface">
      <div>
        <header className="flex flex-col items-center text-center pt-gutter-lg pb-gutter-xl">
          <KopsikaLogo
            sizeClass="w-14 h-14 mb-gutter-md rounded-lg"
            svgClass="w-8 h-8"
          />
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Kopsika UNSIKA
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
            Koperasi Mahasiswa Universitas Singaperbangsa Karawang
          </p>
        </header>

        <main className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg">
          <div
            role="tablist"
            aria-label="Autentikasi"
            className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-lg bg-light-surface-container-low mb-gutter-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "login"}
              onClick={() => {
                setTab("login");
                setErrorMsg(null);
              }}
              className={`py-gutter-sm rounded-lg font-label text-label-lg transition-colors duration-120 ${
                tab === "login"
                  ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "register"}
              onClick={() => {
                setTab("register");
                setErrorMsg(null);
              }}
              className={`py-gutter-sm rounded-lg font-label text-label-lg transition-colors duration-120 ${
                tab === "register"
                  ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              Daftar
            </button>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="mb-gutter-md rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          ) : null}

          {infoMsg ? (
            <div className="mb-gutter-md rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
              {infoMsg}
            </div>
          ) : null}

          {tab === "login" ? (
            <form onSubmit={handleLogin} className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="login-email"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Email Kampus / Terdaftar
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    badge
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@unsika.ac.id"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Kata Sandi
                  </label>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Demo: Kopsika2026!
                  </span>
                </div>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    lock
                  </span>
                  <input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-10 py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Tampilkan kata sandi"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPass ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg transition-colors duration-120 flex items-center justify-center gap-gutter-sm"
              >
                <span>{loading ? "Memproses..." : "Masuk ke Kopsika"}</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleRegister}
              className="flex flex-col gap-gutter-md"
            >
              <div className="rounded-lg bg-warning-container text-on-warning-container px-gutter-md py-gutter-sm font-body text-body-sm">
                Gunakan alamat email aktif milik Anda sendiri (jangan email
                fiktif agar tidak memicu bounce). Untuk uji cepat tanpa mengirim
                email, gunakan tombol <strong>Akun Demo</strong> di tab Masuk.
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-name"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Nama Lengkap
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    person
                  </span>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Siti Rahmawati"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-nim"
                  className="font-label text-label-md text-light-on-surface"
                >
                  NIM / NIDN
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    badge
                  </span>
                  <input
                    id="reg-nim"
                    type="text"
                    required
                    value={nim}
                    onChange={(e) => setNim(e.target.value)}
                    placeholder="2310631170001"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface placeholder:text-light-outline"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-email"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Email Aktif
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    mail
                  </span>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="email.aktif@gmail.com"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-password"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    lock
                  </span>
                  <input
                    id="reg-password"
                    type={showRegPass ? "text" : "password"}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-10 py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass((v) => !v)}
                    aria-label="Tampilkan kata sandi"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showRegPass ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand disabled:opacity-60 font-label text-label-lg transition-colors duration-120 flex items-center justify-center gap-gutter-sm mt-gutter-xs"
              >
                <span>{loading ? "Mendaftarkan..." : "Daftar Akun Baru"}</span>
                <span className="material-symbols-outlined text-[18px]">
                  person_add
                </span>
              </button>
            </form>
          )}

          <div className="mt-gutter-lg pt-gutter-md border-t border-light-outline-variant">
            <p className="font-label text-label-sm text-light-on-surface-variant mb-gutter-sm">
              Isi Cepat Akun Demo (Tanpa Kirim Email • Sandi: Kopsika2026!)
            </p>
            <div className="grid grid-cols-2 gap-gutter-xs">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="px-gutter-sm py-gutter-xs rounded-lg bg-light-surface-container-low hover:bg-light-secondary-container border border-light-outline-variant text-left transition-colors duration-120"
                >
                  <span className="font-label text-label-sm text-light-primary block">
                    {acc.roleHint}
                  </span>
                  <span className="font-body text-[11px] text-light-on-surface-variant truncate block">
                    {acc.label.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </main>
      </div>

      <footer className="text-center pt-gutter-lg flex flex-col gap-gutter-sm">
        <p className="inline-flex items-center justify-center gap-1.5 font-body text-body-sm text-light-on-surface-variant">
          <span className="material-symbols-outlined text-[16px] text-light-primary">
            verified_user
          </span>
          Terhubung dengan akun resmi sivitas akademika UNSIKA
        </p>
        <Link
          href="/"
          className="font-label text-label-md text-light-primary hover:underline"
        >
          Kembali ke Beranda Katalog
        </Link>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen max-w-md mx-auto flex items-center justify-center bg-light-surface text-body-md text-light-on-surface-variant">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
