"use client";

/**
 * Shell layout khusus Kasir POS (/kasir) dengan navigasi tab Kasir/Pre-Order, pintasan keyboard, dan indikator status online/suara.
 */
import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { clearAllClientCartData } from "@/features/cart/cartStorage";
import { getInitials } from "@/lib/utils";
import { KopsikaLogo } from "@/components/ui/KopsikaLogo";

export function KasirShell({
  activeTab,
  onTabChange,
  preorderCount,
  cashierName,
  role,
  children,
}: {
  activeTab: "pos" | "preorder";
  onTabChange: (tab: "pos" | "preorder") => void;
  preorderCount: number;
  cashierName: string;
  role: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const initials = getInitials(cashierName, "KS");

  async function handleLogout() {
    clearAllClientCartData();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-light-surface">
      <aside className="w-full md:w-64 shrink-0 md:min-h-screen bg-light-surface-container-lowest border-b md:border-b-0 md:border-r border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-lg no-print">
        <div className="flex flex-col gap-gutter-xl">
          <div className="flex items-center justify-between md:justify-start gap-gutter-sm px-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <KopsikaLogo />
              <div>
                <span className="font-title text-title-md text-light-on-surface block leading-tight">
                  Kopsika POS
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  Gerai Gedung Rektorat
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="md:hidden text-label-md font-label text-light-error px-gutter-sm py-1 rounded border border-light-outline-variant"
            >
              Keluar
            </button>
          </div>

          <nav aria-label="Menu Kasir" className="grid grid-cols-2 md:flex md:flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => onTabChange("pos")}
              className={`flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-left transition-colors duration-120 ${
                activeTab === "pos"
                  ? "bg-light-primary-container/40 text-light-on-primary-container"
                  : "text-light-on-surface-variant hover:bg-light-surface-container-low"
              }`}
            >
              <span
                className="material-symbols-outlined text-[20px]"
                style={
                  activeTab === "pos"
                    ? { fontVariationSettings: "'FILL' 1" }
                    : undefined
                }
              >
                point_of_sale
              </span>
              <span className="font-label text-label-lg">Kasir POS</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange("preorder")}
              className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg text-left transition-colors duration-120 ${
                activeTab === "preorder"
                  ? "bg-light-primary-container/40 text-light-on-primary-container"
                  : "text-light-on-surface-variant hover:bg-light-surface-container-low"
              }`}
            >
              <span className="flex items-center gap-gutter-md">
                <span
                  className="material-symbols-outlined text-[20px]"
                  style={
                    activeTab === "preorder"
                      ? { fontVariationSettings: "'FILL' 1" }
                      : undefined
                  }
                >
                  inventory
                </span>
                <span className="font-label text-label-lg">
                  Pesanan Pre-Order
                </span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                {preorderCount}
              </span>
            </button>

            <div className="hidden md:flex flex-col gap-gutter-xs pt-gutter-md mt-gutter-md border-t border-light-outline-variant">
              <Link
                href="/"
                className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">
                  storefront
                </span>
                <span className="font-label text-label-lg">Toko Daring</span>
              </Link>
              {role === "admin" ? (
                <Link
                  href="/admin"
                  className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    admin_panel_settings
                  </span>
                  <span className="font-label text-label-lg">Dashboard Admin</span>
                </Link>
              ) : null}
            </div>
          </nav>
        </div>

        <div className="hidden md:flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-title text-title-sm shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <span className="font-title text-title-sm block truncate">
                Kasir: {cashierName}
              </span>
              <span className="inline-flex items-center gap-1 font-body text-body-sm text-success">
                <span className="w-2 h-2 rounded-full bg-success inline-block" />
                Shift Aktif • Online
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container font-label text-label-md transition-colors duration-120"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-gutter-lg md:p-gutter-xl min-w-0">{children}</main>
    </div>
  );
}
