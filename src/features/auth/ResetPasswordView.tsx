"use client";

/**
 * Tampilan pemulihan & penggantian kata sandi via email reset atau pembaruan langsung bagi user yang sudah login.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { KopsikaLogo } from "@/components/ui/KopsikaLogo";

export function ResetPasswordView() {
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (mounted) {
        setHasSession(Boolean(user));
        setChecking(false);
      }
    }
    void check();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (
        event === "PASSWORD_RECOVERY" ||
        event === "SIGNED_IN" ||
        event === "INITIAL_SESSION"
      ) {
        setHasSession(Boolean(session?.user));
        setChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setDoneMsg(null);

    if (newPassword.length < 6) {
      setErrorMsg("Kata sandi baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setErrorMsg(error.message || "Gagal memperbarui kata sandi.");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setDoneMsg(
        "Kata sandi berhasil diperbarui. Anda sekarang dapat melanjutkan ke Kopsika."
      );
    } finally {
      setSaving(false);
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
            Atur Ulang Kata Sandi
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
            Buat kata sandi baru untuk akun Kopsika UNSIKA Anda
          </p>
        </header>

        <main className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          {errorMsg ? (
            <div
              role="alert"
              className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          ) : null}

          {doneMsg ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
                {doneMsg}
              </div>
              <Link
                href="/"
                className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary text-center font-label text-label-lg"
              >
                Lanjut ke Katalog
              </Link>
            </div>
          ) : checking ? (
            <p className="font-body text-body-md text-light-on-surface-variant text-center py-gutter-lg">
              Memeriksa sesi pemulihan akun...
            </p>
          ) : !hasSession ? (
            <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-sm">
              <span className="material-symbols-outlined text-[40px] text-warning">
                lock_reset
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Tautan atur ulang kata sandi tidak ditemukan atau sudah
                kedaluwarsa. Ajukan tautan baru dari halaman masuk.
              </p>
              <Link
                href="/login"
                className="w-full py-gutter-sm px-gutter-lg rounded-lg bg-light-primary text-light-on-primary text-center font-label text-label-lg"
              >
                Kembali ke Halaman Masuk
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="recovery-new-password"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    id="recovery-new-password"
                    type={showPass ? "text" : "password"}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md pr-10 py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Tampilkan kata sandi"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPass ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="recovery-confirm-password"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  id="recovery-confirm-password"
                  type={showPass ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg"
              >
                {saving ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
              </button>
            </form>
          )}
        </main>
      </div>

      <footer className="text-center pt-gutter-lg">
        <Link
          href="/login"
          className="font-label text-label-md text-light-primary hover:underline"
        >
          Kembali ke Halaman Masuk
        </Link>
      </footer>
    </div>
  );
}
