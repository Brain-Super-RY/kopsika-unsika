"use client";

/**
 * Panel Admin Anggota & Poin (`/admin/anggota`) untuk mencari/memfilter akun,
 * menyetujui/menolak pengajuan aktivasi `pelanggan` -> `anggota`, menyesuaikan
 * poin loyalitas, dan mengaktifkan/menonaktifkan akun.
 */
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { MembershipRequest, Profile, UserRole } from "@/lib/constants";
import { formatShortDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AdjustPointsModal } from "./AdjustPointsModal";

export function MembersClient({
  initialMembers,
  initialRequests = [],
}: {
  initialMembers: Profile[];
  initialRequests?: MembershipRequest[];
}) {
  const router = useRouter();
  const [members, setMembers] = useState<Profile[]>(initialMembers);
  const [requests, setRequests] = useState<MembershipRequest[]>(initialRequests);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"semua" | UserRole>("semua");
  const [statusFilter, setStatusFilter] = useState<
    "semua" | "aktif" | "nonaktif"
  >("semua");
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [pointsTarget, setPointsTarget] = useState<Profile | null>(null);
  const [pointsDelta, setPointsDelta] = useState("10");
  const [pointsReason, setPointsReason] = useState("Bonus keaktifan anggota");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function reloadAll() {
    const supabase = createClient();
    const [{ data: memData }, { data: reqData }] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .order("points_balance", { ascending: false }),
      supabase
        .from("membership_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (memData) setMembers(memData as Profile[]);
    if (reqData) setRequests(reqData as MembershipRequest[]);
  }

  async function handleRoleChange(memberId: string, nextRole: UserRole) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ role: nextRole })
        .eq("id", memberId);
      if (error) {
        setErr(error.message);
        return;
      }
      setMsg("Peran akun berhasil diperbarui.");
      await reloadAll();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(m: Profile) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: !m.is_active })
        .eq("id", m.id);
      if (error) {
        setErr(error.message);
        return;
      }
      setMsg(
        `Akun ${m.full_name} ${!m.is_active ? "diaktifkan" : "dinonaktifkan"}.`
      );
      await reloadAll();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAdjustPoints(e: React.FormEvent) {
    e.preventDefault();
    if (!pointsTarget) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const delta = parseInt(pointsDelta, 10) || 0;
      const supabase = createClient();
      const { error } = await supabase.rpc("admin_adjust_member_points", {
        p_user_id: pointsTarget.id,
        p_delta: delta,
        p_reason: pointsReason.trim() || "Penyesuaian Poin Admin",
      });
      if (error) {
        setErr(error.message);
        return;
      }
      setMsg(
        `Poin ${pointsTarget.full_name} disesuaikan (${
          delta >= 0 ? `+${delta}` : delta
        } Poin).`
      );
      setPointsTarget(null);
      await reloadAll();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewRequest(
    req: MembershipRequest,
    decision: "approved" | "rejected"
  ) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/membership-requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          admin_note: decision === "rejected" ? rejectNote.trim() || null : null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErr(json.error || "Gagal memproses pengajuan keanggotaan.");
        return;
      }
      setRejectTargetId(null);
      setRejectNote("");
      setMsg(
        decision === "approved"
          ? `Pengajuan ${req.full_name} disetujui menjadi Anggota.`
          : `Pengajuan ${req.full_name} ditolak.`
      );
      await reloadAll();
      router.refresh();
    } catch {
      setErr("Koneksi terputus saat memproses pengajuan.");
    } finally {
      setBusy(false);
    }
  }

  const pendingRequests = requests.filter((r) => r.status === "pending");
  const recentReviewed = requests
    .filter((r) => r.status !== "pending")
    .slice(0, 5);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== "semua" && m.role !== roleFilter) return false;
      if (statusFilter === "aktif" && !m.is_active) return false;
      if (statusFilter === "nonaktif" && m.is_active) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.member_code.toLowerCase().includes(q) ||
        (m.nim ?? "").toLowerCase().includes(q) ||
        (m.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, roleFilter, statusFilter]);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    roleFilter !== "semua" ||
    statusFilter !== "semua";

  return (
    <>
      <header>
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Anggota &amp; Poin Koperasi
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Kelola pengajuan aktivasi anggota, peran akun, status aktif, serta
          penyesuaian poin sivitas UNSIKA.
        </p>
      </header>

      {err ? (
        <div
          role="alert"
          className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
        >
          {err}
        </div>
      ) : null}

      {msg ? (
        <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
          {msg}
        </div>
      ) : null}

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Pengajuan Anggota Koperasi
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Verifikasi mahasiswa/pelanggan yang mengajukan aktivasi akun
              Anggota Kopsika.
            </p>
          </div>
          <StatusBadge
            label={`${pendingRequests.length} Menunggu`}
            tone={pendingRequests.length > 0 ? "warning" : "success"}
          />
        </div>

        {pendingRequests.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm">
            Belum ada pengajuan keanggotaan yang menunggu verifikasi.
          </p>
        ) : (
          <div className="flex flex-col gap-gutter-sm">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <div>
                    <span className="font-title text-title-sm text-light-on-surface block">
                      {req.full_name}
                    </span>
                    <div className="font-body text-body-sm text-light-on-surface-variant flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                      <span className="font-mono text-mono-md">
                        NIM: {req.nim}
                      </span>
                      {req.phone ? <span>HP: {req.phone}</span> : null}
                      {req.faculty ? <span>{req.faculty}</span> : null}
                      <span>{formatShortDate(req.created_at)}</span>
                    </div>
                    {req.note ? (
                      <p className="font-body text-body-sm text-light-on-surface mt-1">
                        Catatan: {req.note}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex gap-gutter-xs shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewRequest(req, "approved")}
                      className="px-gutter-md py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-on-primary-container disabled:opacity-60"
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectTargetId(
                          rejectTargetId === req.id ? null : req.id
                        );
                        setRejectNote("");
                      }}
                      className="px-gutter-md py-1.5 rounded-lg border border-light-error/40 text-light-error hover:bg-light-error-container/40 font-label text-label-sm disabled:opacity-60"
                    >
                      Tolak
                    </button>
                  </div>
                </div>

                {rejectTargetId === req.id ? (
                  <div className="flex flex-col sm:flex-row gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                    <input
                      type="text"
                      maxLength={300}
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Alasan penolakan (opsional), mis. NIM tidak sesuai"
                      className="flex-1 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface"
                    />
                    <div className="flex gap-gutter-xs">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewRequest(req, "rejected")}
                        className="px-gutter-md py-1.5 rounded-lg bg-light-error text-white font-label text-label-sm disabled:opacity-60"
                      >
                        Konfirmasi Tolak
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRejectTargetId(null)}
                        className="px-gutter-sm py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {recentReviewed.length > 0 ? (
          <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Riwayat Verifikasi Terakhir
            </span>
            <div className="flex flex-wrap gap-gutter-xs">
              {recentReviewed.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-[12px] text-light-on-surface"
                >
                  <span>{r.full_name}</span>
                  <span className="font-mono text-light-on-surface-variant">
                    ({r.nim})
                  </span>
                  <StatusBadge
                    label={r.status === "approved" ? "Disetujui" : "Ditolak"}
                    tone={r.status === "approved" ? "success" : "error"}
                  />
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm">
          <div className="flex flex-1 flex-wrap items-center gap-gutter-sm">
            <div className="relative flex-1 min-w-[220px]">
              <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="search"
                aria-label="Cari anggota"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NIM, ID anggota, atau HP..."
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest pl-9 pr-gutter-sm py-1.5 font-body text-body-sm text-light-on-surface placeholder:text-light-outline"
              />
            </div>

            <select
              aria-label="Filter peran anggota"
              value={roleFilter}
              onChange={(e) =>
                setRoleFilter(e.target.value as "semua" | UserRole)
              }
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1.5 font-label text-label-sm text-light-on-surface"
            >
              <option value="semua">Semua Peran</option>
              <option value="anggota">Anggota</option>
              <option value="pelanggan">Pelanggan</option>
              <option value="kasir">Kasir</option>
              <option value="admin">Admin</option>
            </select>

            <select
              aria-label="Filter status aktif"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "semua" | "aktif" | "nonaktif"
                )
              }
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1.5 font-label text-label-sm text-light-on-surface"
            >
              <option value="semua">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>

            {hasActiveFilter ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setRoleFilter("semua");
                  setStatusFilter("semua");
                }}
                className="px-gutter-sm py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-secondary-container font-label text-label-sm text-light-on-surface"
              >
                Reset
              </button>
            ) : null}
          </div>

          <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
            Menampilkan {filteredMembers.length} dari {members.length} akun
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Nama &amp; ID Anggota
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  NIM / Kontak
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Peran
                </th>
                <th className="px-gutter-md py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Saldo Poin
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-lg py-gutter-md text-right font-label text-label-md text-light-on-surface-variant">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-gutter-lg py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                  >
                    Tidak ada akun yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-title text-title-sm text-light-on-surface block">
                        {m.full_name}
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface-variant">
                        {m.member_code}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-md text-light-on-surface-variant">
                      <span className="block">{m.nim || "-"}</span>
                      {m.phone ? (
                        <span className="font-body text-[12px] text-light-on-surface-variant block">
                          {m.phone}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <select
                        aria-label={`Peran ${m.full_name}`}
                        disabled={busy}
                        value={m.role}
                        onChange={(e) =>
                          handleRoleChange(m.id, e.target.value as UserRole)
                        }
                        className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1 font-label text-label-sm"
                      >
                        <option value="pelanggan">Pelanggan</option>
                        <option value="anggota">Anggota</option>
                        <option value="kasir">Kasir</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right font-title text-title-sm text-light-primary tabular-nums">
                      {m.points_balance.toLocaleString("id-ID")} Poin
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <StatusBadge
                        label={m.is_active ? "Aktif" : "Nonaktif"}
                        tone={m.is_active ? "success" : "error"}
                      />
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right">
                      <div className="inline-flex gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setPointsTarget(m);
                            setPointsDelta("10");
                            setPointsReason("Bonus keaktifan anggota");
                          }}
                          className="px-gutter-sm py-1 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:bg-gold-brand"
                        >
                          Sesuaikan Poin
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(m)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                        >
                          {m.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AdjustPointsModal
        target={pointsTarget}
        pointsDelta={pointsDelta}
        pointsReason={pointsReason}
        busy={busy}
        onPointsDeltaChange={setPointsDelta}
        onPointsReasonChange={setPointsReason}
        onClose={() => setPointsTarget(null)}
        onSubmit={handleAdjustPoints}
      />
    </>
  );
}
