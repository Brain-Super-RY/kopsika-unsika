"use client";

/**
 * Tampilan container autentikasi (/login) yang menggabungkan tab Masuk (LoginForm), Daftar (RegisterForm), dan DemoQuickLogin.
 */
import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isDemoLoginEnabled } from "@/lib/constants";
import { isSafeNextPath } from "@/lib/utils";
import { KopsikaLogo } from "@/components/ui/KopsikaLogo";
import { DemoQuickLogin } from "./DemoQuickLogin";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";

const FORGOT_COOLDOWN_KEY = "kopsika_reset_cooldown_until";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const initialTab =
    searchParams.get("tab") === "register" ? "register" : "login";
  const demoEnabled = isDemoLoginEnabled();

  const [tab, setTab] = useState<"login" | "register">(initialTab);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    if (nextPath && isSafeNextPath(nextPath)) {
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

  function clearMessages() {
    setErrorMsg(null);
    setInfoMsg(null);
  }

  function handleSelectDemo(demoEmail: string) {
    setTab("login");
    setForgotMode(false);
    clearMessages();
    setEmail(demoEmail);
    setPassword("Kopsika2026!");
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearMessages();
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg("Masukkan alamat email terdaftar yang valid.");
      return;
    }

    try {
      const until = Number(
        window.localStorage.getItem(FORGOT_COOLDOWN_KEY) || "0"
      );
      if (until > Date.now()) {
        const waitSec = Math.ceil((until - Date.now()) / 1000);
        setErrorMsg(
          `Mohon tunggu ${waitSec} detik sebelum meminta tautan reset lagi.`
        );
        return;
      }
    } catch {
      // Ignore storage errors
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setErrorMsg(error.message || "Gagal mengirim tautan atur ulang sandi.");
        return;
      }
      try {
        window.localStorage.setItem(
          FORGOT_COOLDOWN_KEY,
          String(Date.now() + 60_000)
        );
      } catch {
        // Ignore storage errors
      }
      setInfoMsg(
        "Tautan atur ulang kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam."
      );
    } finally {
      setLoading(false);
    }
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
            forgotMode ? (
              <form
                onSubmit={handleResetSubmit}
                className="flex flex-col gap-gutter-md"
              >
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                  Masukkan email akun Kopsika Anda untuk menerima tautan atur
                  ulang kata sandi.
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="reset-email"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Email Terdaftar
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                      mail
                    </span>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="nama@unsika.ac.id"
                      className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg transition-colors duration-120"
                >
                  {loading ? "Mengirim..." : "Kirim Tautan Atur Ulang"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    clearMessages();
                  }}
                  className="font-label text-label-md text-light-primary hover:underline text-center"
                >
                  Kembali ke Masuk
                </button>
              </form>
            ) : (
              <LoginForm
                email={email}
                password={password}
                loading={loading}
                onEmailChange={setEmail}
                onPasswordChange={setPassword}
                onLoadingChange={setLoading}
                onError={setErrorMsg}
                onClearMessages={clearMessages}
                onSuccess={redirectByRole}
                onForgotPassword={() => {
                  clearMessages();
                  setResetEmail(email);
                  setForgotMode(true);
                }}
              />
            )
          ) : (
            <RegisterForm
              loading={loading}
              onLoadingChange={setLoading}
              onError={setErrorMsg}
              onClearMessages={clearMessages}
              onSessionReady={redirectByRole}
              onRegisteredNeedsVerify={(cleanEmail) => {
                setInfoMsg(
                  "Akun terdaftar! Jika konfirmasi email aktif, cek kotak masuk email asli Anda untuk memverifikasi akun."
                );
                setTab("login");
                setForgotMode(false);
                setEmail(cleanEmail);
              }}
            />
          )}

          {demoEnabled && !forgotMode ? (
            <DemoQuickLogin onSelect={handleSelectDemo} />
          ) : null}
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

export function AuthView() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen max-w-md mx-auto flex items-center justify-center bg-light-surface text-body-md text-light-on-surface-variant">
          Memuat halaman masuk...
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
