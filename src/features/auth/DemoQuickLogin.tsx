"use client";

/**
 * Panel tombol login cepat akun demo (Admin, Kasir, Anggota, Pelanggan) untuk pengujian dan demonstrasi proyek.
 */
import React from "react";
import { DEMO_ACCOUNTS } from "@/lib/constants";

export function DemoQuickLogin({
  onSelect,
}: {
  onSelect: (email: string) => void;
}) {
  return (
    <div className="mt-gutter-lg pt-gutter-md border-t border-light-outline-variant">
      <p className="font-label text-label-sm text-light-on-surface-variant mb-gutter-sm">
        Isi Cepat Akun Demo (Tanpa Kirim Email • Sandi: Kopsika2026!)
      </p>
      <div className="grid grid-cols-2 gap-gutter-xs">
        {DEMO_ACCOUNTS.map((acc) => (
          <button
            key={acc.email}
            type="button"
            onClick={() => onSelect(acc.email)}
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
  );
}
