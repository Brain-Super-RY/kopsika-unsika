"use client";

/**
 * Form masuk pengguna dengan validasi email/password via Supabase Auth dan redirect aman ke halaman tujuan.
 */
import React, { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isDemoLoginEnabled } from "@/lib/constants";

export function LoginForm({
  email,
  password,
  loading,
  onEmailChange,
  onPasswordChange,
  onLoadingChange,
  onError,
  onClearMessages,
  onSuccess,
  onForgotPassword,
}: {
  email: string;
  password: string;
  loading: boolean;
  onEmailChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onLoadingChange: (v: boolean) => void;
  onError: (msg: string) => void;
  onClearMessages: () => void;
  onSuccess: (userId: string) => Promise<void>;
  onForgotPassword?: () => void;
}) {
  const [showPass, setShowPass] = useState(false);
  const demoEnabled = isDemoLoginEnabled();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onClearMessages();
    onLoadingChange(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        onError(
          error?.message === "Invalid login credentials"
            ? "Email atau kata sandi salah. Silakan periksa kembali."
            : error?.message || "Gagal masuk ke akun."
        );
        return;
      }
      await onSuccess(data.user.id);
    } finally {
      onLoadingChange(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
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
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="nama@unsika.ac.id"
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline"
          />
        </div>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="login-password"
            className="font-label text-label-md text-light-on-surface"
          >
            Kata Sandi
          </label>
          <div className="flex items-center gap-gutter-sm">
            {demoEnabled ? (
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Demo: Kopsika2026!
              </span>
            ) : null}
            {onForgotPassword ? (
              <button
                type="button"
                onClick={onForgotPassword}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                Lupa kata sandi?
              </button>
            ) : null}
          </div>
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
            onChange={(e) => onPasswordChange(e.target.value)}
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
  );
}
