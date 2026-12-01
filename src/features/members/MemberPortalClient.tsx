"use client";

/**
 * Portal Akun (`/akun`).
 * Role `pelanggan` melihat Riwayat Pesanan, Pengaturan Profil, dan form Aktivasi
 * Anggota; role `anggota` ke atas mendapat tambahan kartu Poin dan estimasi SHU.
 */
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { clearAllClientCartData } from "@/features/cart/cartStorage";
import {
  ORDER_STATUS_META,
  type MembershipRequest,
  type OrderStatus,
  type Profile,
} from "@/lib/constants";
import { formatRupiah, formatShortDate, getInitials } from "@/lib/utils";
import { MobileShell } from "@/components/layout/MobileShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MemberShuChart, type ShuHistoryRow } from "./MemberShuChart";

interface MemberOrderRow {
  id: string;
  order_code: string;
  total_amount: number;
  status: OrderStatus;
  points_earned: number;
  created_at: string;
}

interface PointLedgerRow {
  id: string;
  points: number;
  description: string;
  created_at: string;
}

export function MemberPortalClient({
  profile,
  orders,
  points,
  shuHistory,
  latestMembershipRequest = null,
}: {
  profile: Profile;
  orders: MemberOrderRow[];
  points: PointLedgerRow[];
  shuHistory: ShuHistoryRow[];
  latestMembershipRequest?: MembershipRequest | null;
}) {
  const router = useRouter();
  const [currentProfile, setCurrentProfile] = useState<Profile>(profile);
  const [tab, setTab] = useState<"riwayat" | "poin" | "shu" | "pengaturan">(
    "riwayat"
  );

  const [fullNameInput, setFullNameInput] = useState(profile.full_name);
  const [nimInput, setNimInput] = useState(profile.nim ?? "");
  const [phoneInput, setPhoneInput] = useState(profile.phone ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  const [membershipRequest, setMembershipRequest] =
    useState<MembershipRequest | null>(latestMembershipRequest);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqNim, setReqNim] = useState(profile.nim ?? "");
  const [reqPhone, setReqPhone] = useState(profile.phone ?? "");
  const [reqFaculty, setReqFaculty] = useState("");
  const [reqNote, setReqNote] = useState("");
  const [reqBusy, setReqBusy] = useState(false);
  const [reqErr, setReqErr] = useState<string | null>(null);

  const initials = getInitials(currentProfile.full_name, "KP");
  const isMemberEligible = currentProfile.role !== "pelanggan";

  async function handleLogout() {
    clearAllClientCartData();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullNameInput,
          nim: nimInput,
          phone: phoneInput,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        profile?: Profile;
      };
      if (!res.ok || !json.profile) {
        setProfileErr(json.error || "Gagal memperbarui profil.");
        return;
      }
      setCurrentProfile(json.profile);
      setFullNameInput(json.profile.full_name);
      setNimInput(json.profile.nim ?? "");
      setPhoneInput(json.profile.phone ?? "");
      setProfileMsg("Profil berhasil diperbarui.");
      router.refresh();
    } catch {
      setProfileErr("Koneksi terputus saat menyimpan profil.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPassMsg(null);
    setPassErr(null);

    if (newPass.length < 6) {
      setPassErr("Kata sandi baru minimal 6 karakter.");
      return;
    }
    if (newPass !== confirmPass) {
      setPassErr("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setPassBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) {
        setPassErr(error.message || "Gagal memperbarui kata sandi.");
        return;
      }
      setNewPass("");
      setConfirmPass("");
      setPassMsg("Kata sandi berhasil diperbarui.");
    } finally {
      setPassBusy(false);
    }
  }

  async function handleSubmitMembership(e: React.FormEvent) {
    e.preventDefault();
    setReqBusy(true);
    setReqErr(null);
    try {
      const res = await fetch("/api/membership-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nim: reqNim,
          phone: reqPhone,
          faculty: reqFaculty,
          note: reqNote,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        result?: { request_id?: string };
      };
      if (!res.ok) {
        setReqErr(json.error || "Gagal mengirim pengajuan keanggotaan.");
        return;
      }
      const trimmedNim = reqNim.trim();
      const trimmedPhone = reqPhone.trim() || null;
      setCurrentProfile((prev) => ({
        ...prev,
        nim: trimmedNim,
        phone: trimmedPhone ?? prev.phone ?? null,
      }));
      setNimInput(trimmedNim);
      if (trimmedPhone) setPhoneInput(trimmedPhone);
      setMembershipRequest({
        id: json.result?.request_id ?? "pending",
        user_id: currentProfile.id,
        full_name: currentProfile.full_name,
        nim: trimmedNim,
        phone: trimmedPhone,
        faculty: reqFaculty.trim() || null,
        note: reqNote.trim() || null,
        status: "pending",
        admin_note: null,
        reviewed_at: null,
        created_at: new Date().toISOString(),
      });
      setReqOpen(false);
      router.refresh();
    } catch {
      setReqErr("Koneksi terputus saat mengirim pengajuan.");
    } finally {
      setReqBusy(false);
    }
  }

  return (
    <MobileShell activeTab="akun">
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
          Portal Anggota
        </h1>
        <span className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary-container">
          <span className="material-symbols-outlined text-[15px]">
            verified
          </span>
          <span className="font-label text-label-sm">
            {currentProfile.role === "admin"
              ? "Admin"
              : currentProfile.role === "kasir"
              ? "Kasir"
              : currentProfile.role === "pelanggan"
              ? "Pelanggan Kampus"
              : "Anggota Aktif"}
          </span>
        </span>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <section className="rounded-md bg-light-primary text-light-on-primary p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md min-w-0">
              <div className="w-12 h-12 rounded-full bg-gold-bright text-light-on-primary-container flex items-center justify-center shrink-0">
                <span className="font-title text-title-md">{initials}</span>
              </div>
              <div className="min-w-0">
                <h2 className="font-title text-title-lg text-light-on-primary truncate">
                  {currentProfile.full_name}
                </h2>
                <span className="font-mono text-mono-md text-light-on-primary opacity-90 block">
                  ID: {currentProfile.member_code}
                </span>
                {currentProfile.nim ? (
                  <span className="font-mono text-[12px] text-light-on-primary opacity-80 block">
                    NIM: {currentProfile.nim}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {isMemberEligible ? (
            <div className="rounded-lg bg-light-on-primary-container/30 px-gutter-md py-gutter-sm flex items-center justify-between">
              <div>
                <span className="font-body text-body-sm text-light-on-primary block">
                  Total Poin Koperasi
                </span>
                <span className="font-headline text-headline-md text-light-on-primary tabular-nums">
                  {currentProfile.points_balance.toLocaleString("id-ID")} Poin
                </span>
              </div>
              <span className="material-symbols-outlined text-[28px] text-gold-bright">
                stars
              </span>
            </div>
          ) : null}
        </section>

        {currentProfile.role === "pelanggan" ? (
          <section className="rounded-md bg-warning-container/70 border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[20px] text-warning shrink-0 mt-0.5">
                  card_membership
                </span>
                <div>
                  <h3 className="font-title text-title-sm text-on-warning-container">
                    Aktivasi Anggota Koperasi
                  </h3>
                  <p className="font-body text-body-sm text-on-warning-container mt-0.5">
                    {membershipRequest?.status === "pending"
                      ? "Pengajuan keanggotaan Anda sedang menunggu verifikasi pengurus Kopsika."
                      : membershipRequest?.status === "rejected"
                      ? `Pengajuan sebelumnya ditolak${
                          membershipRequest.admin_note
                            ? `: ${membershipRequest.admin_note}`
                            : "."
                        }`
                      : "Akun Pelanggan Kampus belum mendapat poin belanja & SHU tahunan. Ajukan aktivasi Anggota Koperasi UNSIKA di sini."}
                  </p>
                </div>
              </div>
              {membershipRequest?.status === "pending" ? (
                <StatusBadge label="Menunggu" tone="warning" />
              ) : membershipRequest?.status === "rejected" ? (
                <StatusBadge label="Ditolak" tone="error" />
              ) : null}
            </div>

            {membershipRequest?.status === "pending" ? (
              <div className="rounded-lg bg-light-surface-container-lowest/90 border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-[12px] text-light-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
                <span>NIM: {membershipRequest.nim}</span>
                {membershipRequest.faculty ? (
                  <span>Fakultas: {membershipRequest.faculty}</span>
                ) : null}
                <span>
                  Diajukan: {formatShortDate(membershipRequest.created_at)}
                </span>
              </div>
            ) : !reqOpen ? (
              <button
                type="button"
                onClick={() => {
                  setReqErr(null);
                  setReqNim(currentProfile.nim ?? "");
                  setReqPhone(currentProfile.phone ?? "");
                  setReqOpen(true);
                }}
                className="self-start px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-on-primary-container transition-colors duration-120"
              >
                {membershipRequest?.status === "rejected"
                  ? "Ajukan Ulang Anggota"
                  : "Ajukan Jadi Anggota Koperasi"}
              </button>
            ) : (
              <form
                onSubmit={handleSubmitMembership}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
              >
                {reqErr ? (
                  <div
                    role="alert"
                    className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm"
                  >
                    {reqErr}
                  </div>
                ) : null}
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="req-nim"
                    className="font-label text-label-sm text-light-on-surface"
                  >
                    NIM / NIDN *
                  </label>
                  <input
                    id="req-nim"
                    type="text"
                    required
                    minLength={5}
                    maxLength={30}
                    value={reqNim}
                    onChange={(e) => setReqNim(e.target.value)}
                    placeholder="2310631170001"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-sm py-1.5 font-mono text-mono-md text-light-on-surface"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="req-phone"
                      className="font-label text-label-sm text-light-on-surface"
                    >
                      No. WhatsApp / HP
                    </label>
                    <input
                      id="req-phone"
                      type="text"
                      maxLength={25}
                      value={reqPhone}
                      onChange={(e) => setReqPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="req-faculty"
                      className="font-label text-label-sm text-light-on-surface"
                    >
                      Fakultas / Prodi
                    </label>
                    <input
                      id="req-faculty"
                      type="text"
                      maxLength={100}
                      value={reqFaculty}
                      onChange={(e) => setReqFaculty(e.target.value)}
                      placeholder="Ilmu Komputer / Informatika"
                      className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="req-note"
                    className="font-label text-label-sm text-light-on-surface"
                  >
                    Catatan (Opsional)
                  </label>
                  <input
                    id="req-note"
                    type="text"
                    maxLength={300}
                    value={reqNote}
                    onChange={(e) => setReqNote(e.target.value)}
                    placeholder="Mahasiswa aktif semester genap"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface"
                  />
                </div>
                <div className="flex gap-gutter-xs justify-end pt-1">
                  <button
                    type="button"
                    disabled={reqBusy}
                    onClick={() => setReqOpen(false)}
                    className="px-gutter-sm py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-on-surface"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={reqBusy}
                    className="px-gutter-md py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm disabled:opacity-60"
                  >
                    {reqBusy ? "Mengirim..." : "Kirim Pengajuan"}
                  </button>
                </div>
              </form>
            )}
          </section>
        ) : null}

        {currentProfile.role === "kasir" || currentProfile.role === "admin" ? (
          <section className="rounded-md bg-light-surface-variant border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
            <div>
              <span className="font-title text-title-sm text-light-on-surface block">
                Akses Petugas Kopsika
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Buka panel operasional{" "}
                {currentProfile.role === "admin" ? "Admin & POS" : "Kasir POS"}
              </span>
            </div>
            <div className="flex gap-gutter-xs">
              <Link
                href="/kasir"
                className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Kasir POS
              </Link>
              {currentProfile.role === "admin" ? (
                <Link
                  href="/admin"
                  className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-label-md"
                >
                  Admin
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        <div
          role="tablist"
          aria-label="Menu Portal Anggota"
          className={`grid gap-gutter-xs p-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant ${
            isMemberEligible ? "grid-cols-4" : "grid-cols-2"
          }`}
        >
          {(isMemberEligible
            ? ([
                { key: "riwayat", label: "Riwayat" },
                { key: "poin", label: "Poin" },
                { key: "shu", label: "SHU" },
                { key: "pengaturan", label: "Pengaturan" },
              ] as const)
            : ([
                { key: "riwayat", label: "Riwayat" },
                { key: "pengaturan", label: "Pengaturan" },
              ] as const)
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`py-gutter-sm rounded-lg font-label text-label-sm transition-colors duration-120 ${
                  active
                    ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {isMemberEligible && (tab === "riwayat" || tab === "shu") ? (
          <MemberShuChart shuHistory={shuHistory} />
        ) : null}

        {tab === "riwayat" ? (
          <section className="flex flex-col gap-gutter-md">
            <h3 className="font-title text-title-md text-light-on-surface">
              Riwayat Transaksi
            </h3>
            {orders.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg text-center">
                Belum ada riwayat transaksi.
              </p>
            ) : (
              orders.map((o) => {
                const meta = ORDER_STATUS_META[o.status];
                return (
                  <article
                    key={o.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {formatShortDate(o.created_at)}
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface">
                        #{o.order_code}
                      </span>
                      <span className="font-title text-title-sm text-light-primary tabular-nums">
                        {formatRupiah(o.total_amount)}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-gutter-xs">
                      <StatusBadge label={meta.label} tone={meta.tone} />
                      {o.points_earned > 0 ? (
                        <span className="font-label text-label-sm text-light-primary tabular-nums">
                          +{o.points_earned} Poin
                        </span>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        ) : null}

        {isMemberEligible && tab === "poin" ? (
          <section className="flex flex-col gap-gutter-md">
            <h3 className="font-title text-title-md text-light-on-surface">
              Mutasi Poin Anggota
            </h3>
            {points.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg text-center">
                Belum ada mutasi poin tercatat.
              </p>
            ) : (
              points.map((pt) => (
                <div
                  key={pt.id}
                  className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md"
                >
                  <div>
                    <p className="font-title text-title-sm text-light-on-surface">
                      {pt.description}
                    </p>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {formatShortDate(pt.created_at)}
                    </span>
                  </div>
                  <span
                    className={`font-title text-title-sm tabular-nums ${
                      pt.points >= 0 ? "text-success" : "text-light-error"
                    }`}
                  >
                    {pt.points >= 0 ? `+${pt.points}` : pt.points} Poin
                  </span>
                </div>
              ))
            )}
          </section>
        ) : null}

        {tab === "pengaturan" ? (
          <div className="flex flex-col gap-gutter-lg">
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-md text-light-on-surface">
                Edit Profil Akun
              </h3>
              {profileErr ? (
                <div
                  role="alert"
                  className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
                >
                  {profileErr}
                </div>
              ) : null}
              {profileMsg ? (
                <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
                  {profileMsg}
                </div>
              ) : null}
              <form
                onSubmit={handleSaveProfile}
                className="flex flex-col gap-gutter-sm"
              >
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="profile-fullname"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={fullNameInput}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="profile-nim"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    NIM / NIDN
                  </label>
                  <input
                    id="profile-nim"
                    type="text"
                    maxLength={30}
                    value={nimInput}
                    onChange={(e) => setNimInput(e.target.value)}
                    placeholder="2310631170001"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="profile-phone"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Nomor WhatsApp / HP
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    maxLength={25}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="081234567890"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="mt-1 py-gutter-sm px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg"
                >
                  {profileBusy ? "Menyimpan..." : "Simpan Perubahan Profil"}
                </button>
              </form>
            </section>

            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-md text-light-on-surface">
                Ganti Kata Sandi
              </h3>
              {passErr ? (
                <div
                  role="alert"
                  className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
                >
                  {passErr}
                </div>
              ) : null}
              {passMsg ? (
                <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
                  {passMsg}
                </div>
              ) : null}
              <form
                onSubmit={handleChangePassword}
                className="flex flex-col gap-gutter-sm"
              >
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="account-new-password"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Kata Sandi Baru
                  </label>
                  <input
                    id="account-new-password"
                    type="password"
                    required
                    minLength={6}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="account-confirm-password"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    id="account-confirm-password"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  disabled={passBusy}
                  className="mt-1 py-gutter-sm px-gutter-lg rounded-lg border border-light-primary text-light-primary hover:bg-light-primary-container/30 disabled:opacity-60 font-label text-label-lg"
                >
                  {passBusy ? "Memperbarui..." : "Perbarui Kata Sandi"}
                </button>
              </form>
            </section>
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-gutter-sm px-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container font-label text-label-lg transition-colors duration-120 flex items-center justify-center gap-gutter-xs"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span>Keluar Akun</span>
        </button>
      </main>
    </MobileShell>
  );
}
