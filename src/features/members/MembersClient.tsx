"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile, UserRole } from "@/lib/constants";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AdjustPointsModal } from "./AdjustPointsModal";

export function MembersClient({
  initialMembers,
}: {
  initialMembers: Profile[];
}) {
  const router = useRouter();
  const [members, setMembers] = useState<Profile[]>(initialMembers);
  const [pointsTarget, setPointsTarget] = useState<Profile | null>(null);
  const [pointsDelta, setPointsDelta] = useState("10");
  const [pointsReason, setPointsReason] = useState("Bonus keaktifan anggota");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function reloadMembers() {
    const supabase = createClient();
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("points_balance", { ascending: false });
    if (data) setMembers(data as Profile[]);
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
      await reloadMembers();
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
      await reloadMembers();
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
      await reloadMembers();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header>
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Anggota &amp; Poin Koperasi
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Kelola peran akun, status keanggotaan aktif, serta penyesuaian poin
          sivitas UNSIKA.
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

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  Nama &amp; ID Anggota
                </th>
                <th className="px-gutter-md py-gutter-md font-label text-label-md text-light-on-surface-variant">
                  NIM / NIDN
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
              {members.map((m) => (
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
                    {m.nim || "-"}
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
              ))}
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
