"use client";

/**
 * Form pendaftaran akun baru (otomatis mendapat role awal pelanggan) dengan validasi NIM dan kata sandi.
 */
import React, { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isDemoLoginEnabled } from "@/lib/constants";

const SIGNUP_COOLDOWN_KEY = "kopsika_signup_cooldown_until";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function RegisterForm({
  loading,
  onLoadingChange,
  onError,
  onClearMessages,
  onSessionReady,
  onRegisteredNeedsVerify,
}: {
  loading: boolean;
  onLoadingChange: (v: boolean) => void;
  onError: (msg: string) => void;
  onClearMessages: () => void;
  onSessionReady: (userId: string) => Promise<void>;
  onRegisteredNeedsVerify: (cleanEmail: string) => void;
}) {
  const demoEnabled = isDemoLoginEnabled();
  const [fullName, setFullName] = useState("");
  const [nim, setNim] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPass, setShowRegPass] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onClearMessages();

    const cleanEmail = regEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      onError("Format alamat email tidak valid.");
      return;
    }

    if (regPassword.length < 6) {
      onError("Kata sandi minimal 6 karakter.");
      return;
    }

    try {
      const until = Number(
        window.localStorage.getItem(SIGNUP_COOLDOWN_KEY) || "0"
      );
      if (until > Date.now()) {
        const waitSec = Math.ceil((until - Date.now()) / 1000);
        onError(
          `Mohon tunggu ${waitSec} detik sebelum mendaftar lagi untuk menjaga kuota email server.`
        );
        return;
      }
    } catch {
      // Ignore storage read errors
    }

    onLoadingChange(true);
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
          onError(
            "Batas pengiriman email verifikasi Supabase tercapai sementara. Silakan gunakan Akun Demo di tab Masuk."
          );
        } else {
          onError(error.message);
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
        await onSessionReady(data.user.id);
        return;
      }
      onRegisteredNeedsVerify(cleanEmail);
    } finally {
      onLoadingChange(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
      <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant px-gutter-md py-gutter-sm font-body text-body-sm">
        Akun baru terdaftar sebagai Pelanggan Kampus.
        {demoEnabled ? (
          <>
            {" "}
            Untuk uji cepat peran lain, gunakan tombol{" "}
            <strong>Akun Demo</strong> di tab Masuk.
          </>
        ) : null}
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
  );
}
