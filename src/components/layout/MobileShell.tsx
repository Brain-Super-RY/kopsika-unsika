"use client";

/**
 * Shell layout utama pembeli (toko daring & portal akun) dengan bottom navigation bar mobile dan tombol keranjang.
 */
import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/features/cart/CartContext";

export function CartNavButton() {
  const { totalCount, hydrated } = useCart();

  return (
    <Link
      href="/keranjang"
      aria-label="Keranjang Belanja"
      className="relative w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-120"
    >
      <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
      {hydrated && totalCount > 0 ? (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-light-primary text-light-on-primary font-label text-[10px] leading-[18px] text-center tabular-nums">
          {totalCount}
        </span>
      ) : null}
    </Link>
  );
}

const NAV_ITEMS = [
  { key: "beranda", href: "/", icon: "home", label: "Beranda" },
  { key: "katalog", href: "/katalog", icon: "grid_view", label: "Katalog" },
  { key: "pesanan", href: "/pesanan", icon: "receipt_long", label: "Pesanan" },
  { key: "akun", href: "/akun", icon: "person", label: "Akun" },
] as const;

type MobileTabKey = (typeof NAV_ITEMS)[number]["key"];

export function MobileShell({
  activeTab,
  children,
  hideBottomNav = false,
}: {
  activeTab?: MobileTabKey;
  children: React.ReactNode;
  hideBottomNav?: boolean;
}) {
  const pathname = usePathname();
  const [pendingNav, setPendingNav] = useState<{
    key: MobileTabKey;
    fromPath: string;
  } | null>(null);

  const isNavigating =
    pendingNav !== null &&
    pendingNav.fromPath === pathname &&
    activeTab !== pendingNav.key;

  const displayedTab = isNavigating ? pendingNav.key : activeTab;

  return (
    <div
      className={`min-h-screen flex flex-col max-w-md mx-auto bg-light-surface ${
        hideBottomNav ? "pb-6" : "pb-20"
      }`}
    >
      {children}

      {!hideBottomNav ? (
        <nav
          aria-label="Navigasi Utama"
          className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-lg py-gutter-sm grid grid-cols-4 gap-gutter-xs"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = displayedTab === item.key;
            const isPendingItem = isNavigating && pendingNav?.key === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => {
                  if (item.key !== activeTab) {
                    setPendingNav({ key: item.key, fromPath: pathname });
                  }
                }}
                className={`relative flex flex-col items-center gap-0.5 transition-colors duration-120 ${
                  isActive
                    ? "text-light-primary"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                <span
                  className="material-symbols-outlined text-[22px]"
                  style={
                    isActive
                      ? { fontVariationSettings: "'FILL' 1" }
                      : undefined
                  }
                >
                  {item.icon}
                </span>
                {isPendingItem ? (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-gold-brand animate-ping absolute top-0 right-5"
                  />
                ) : null}
                <span className="font-label text-label-sm">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
