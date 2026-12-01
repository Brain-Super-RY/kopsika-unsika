"use client";

/**
 * Shell layout desktop/mobile khusus Admin (/admin/*) berisi sidebar navigasi, info akun pengurus, dan tombol keluar.
 */
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { clearAllClientCartData } from "@/features/cart/cartStorage";
import { getInitials } from "@/lib/utils";
import { KopsikaLogo } from "@/components/ui/KopsikaLogo";

const ADMIN_LINKS = [
  { key: "dashboard", href: "/admin", icon: "dashboard", label: "Dashboard" },
  {
    key: "inventaris",
    href: "/admin/inventaris",
    icon: "inventory_2",
    label: "Produk & Inventaris",
  },
  {
    key: "anggota",
    href: "/admin/anggota",
    icon: "group",
    label: "Anggota & Poin",
  },
  {
    key: "shu",
    href: "/admin/shu",
    icon: "account_balance_wallet",
    label: "SHU",
  },
  {
    key: "laporan",
    href: "/admin/shu#laporan",
    icon: "bar_chart",
    label: "Laporan",
  },
] as const;

type AdminNavKey = (typeof ADMIN_LINKS)[number]["key"];

function resolveNavFromPath(pathname: string, preferLaporan: boolean): AdminNavKey {
  if (pathname.startsWith("/admin/inventaris")) return "inventaris";
  if (pathname.startsWith("/admin/anggota")) return "anggota";
  if (pathname.startsWith("/admin/shu")) return preferLaporan ? "laporan" : "shu";
  return "dashboard";
}

export function AdminShell({
  adminName = "Admin Pengurus",
  children,
}: {
  adminName?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [preferLaporan, setPreferLaporan] = useState(false);
  const [pendingNav, setPendingNav] = useState<{
    key: AdminNavKey;
    fromPath: string;
  } | null>(null);

  const isNavigating =
    pendingNav !== null &&
    pendingNav.fromPath === pathname &&
    resolveNavFromPath(pathname, preferLaporan) !== pendingNav.key;

  const activeNav: AdminNavKey = isNavigating
    ? pendingNav.key
    : resolveNavFromPath(pathname, preferLaporan);

  const initials = getInitials(adminName, "AD");

  async function handleLogout() {
    clearAllClientCartData();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-light-surface">
      <aside className="w-full md:w-64 shrink-0 md:min-h-screen bg-light-surface-container-lowest border-b md:border-b-0 md:border-r border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xl">
          <div className="flex items-center justify-between md:justify-start gap-gutter-sm px-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <KopsikaLogo />
              <div>
                <span className="font-title text-title-md text-light-on-surface block leading-tight">
                  Kopsika Admin
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant block">
                  Pengurus UNSIKA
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

          <nav aria-label="Menu Admin" className="flex flex-wrap md:flex-col gap-gutter-xs">
            {ADMIN_LINKS.map((item) => {
              const isActive = activeNav === item.key;
              const isPendingItem = isNavigating && pendingNav?.key === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={() => {
                    setPreferLaporan(item.key === "laporan");
                    if (
                      item.key !== resolveNavFromPath(pathname, item.key === "laporan")
                    ) {
                      setPendingNav({ key: item.key, fromPath: pathname });
                    }
                  }}
                  className={`flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-lg transition-colors duration-120 ${
                    isActive
                      ? "bg-light-primary-container/40 text-light-on-primary-container"
                      : "text-light-on-surface-variant hover:bg-light-surface-container-low"
                  }`}
                >
                  <span className="flex items-center gap-gutter-md">
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={
                        isActive
                          ? { fontVariationSettings: "'FILL' 1" }
                          : undefined
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg">{item.label}</span>
                  </span>
                  {isPendingItem ? (
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full border-2 border-light-primary border-t-transparent animate-spin shrink-0"
                    />
                  ) : null}
                </Link>
              );
            })}

            <div className="hidden md:flex flex-col gap-gutter-xs pt-gutter-md mt-gutter-md border-t border-light-outline-variant">
              <Link
                href="/kasir"
                className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">
                  point_of_sale
                </span>
                <span className="font-label text-label-lg">Kasir POS</span>
              </Link>
              <Link
                href="/"
                className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">
                  storefront
                </span>
                <span className="font-label text-label-lg">Toko Daring</span>
              </Link>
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
                {adminName}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant block">
                Kopsika Pusat
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg border border-light-outline-variant text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container font-label text-label-md transition-colors duration-120"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-xl min-w-0">
        {children}
      </main>
    </div>
  );
}
