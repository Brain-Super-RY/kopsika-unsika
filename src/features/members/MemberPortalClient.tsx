"use client";

import React, { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { clearAllClientCartData } from "@/features/cart/cartStorage";
import {
  ORDER_STATUS_META,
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
}: {
  profile: Profile;
  orders: MemberOrderRow[];
  points: PointLedgerRow[];
  shuHistory: ShuHistoryRow[];
}) {
  const [tab, setTab] = useState<"riwayat" | "poin" | "shu">("riwayat");
  const initials = getInitials(profile.full_name, "KP");

  async function handleLogout() {
    clearAllClientCartData();
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/login");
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
            {profile.role === "admin"
              ? "Admin"
              : profile.role === "kasir"
              ? "Kasir"
              : profile.role === "pelanggan"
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
                  {profile.full_name}
                </h2>
                <span className="font-mono text-mono-md text-light-on-primary opacity-90 block">
                  ID: {profile.member_code}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-light-on-primary-container/30 px-gutter-md py-gutter-sm flex items-center justify-between">
            <div>
              <span className="font-body text-body-sm text-light-on-primary block">
                Total Poin Koperasi
              </span>
              <span className="font-headline text-headline-md text-light-on-primary tabular-nums">
                {profile.points_balance.toLocaleString("id-ID")} Poin
              </span>
            </div>
            <span className="material-symbols-outlined text-[28px] text-gold-bright">
              stars
            </span>
          </div>
        </section>

        {profile.role === "pelanggan" ? (
          <section className="rounded-md bg-warning-container border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-warning shrink-0 mt-0.5">
              info
            </span>
            <p className="font-body text-body-sm text-on-warning-container">
              Akun Anda berstatus <strong>Pelanggan Kampus</strong>. Poin
              keanggotaan dan pembagian SHU tahunan khusus untuk{" "}
              <strong>Anggota Koperasi</strong> aktif—hubungi pengurus Kopsika
              UNSIKA untuk aktivasi keanggotaan.
            </p>
          </section>
        ) : null}

        {profile.role === "kasir" || profile.role === "admin" ? (
          <section className="rounded-md bg-light-surface-variant border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
            <div>
              <span className="font-title text-title-sm text-light-on-surface block">
                Akses Petugas Kopsika
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Buka panel operasional{" "}
                {profile.role === "admin" ? "Admin & POS" : "Kasir POS"}
              </span>
            </div>
            <div className="flex gap-gutter-xs">
              <Link
                href="/kasir"
                className="px-gutter-md py-gutter-xs rounded-lg bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Kasir POS
              </Link>
              {profile.role === "admin" ? (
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
          className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant"
        >
          {(
            [
              { key: "riwayat", label: "Riwayat" },
              { key: "poin", label: "Poin" },
              { key: "shu", label: "SHU" },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`py-gutter-sm rounded-lg font-label text-label-md transition-colors duration-120 ${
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

        {tab === "riwayat" || tab === "shu" ? (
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

        {tab === "poin" ? (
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
