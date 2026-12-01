/**
 * Root layout Next.js yang memuat font Plus Jakarta Sans & JetBrains Mono, metadata PWA, CartProvider, serta PwaRegistrar.
 */
import type { Metadata, Viewport } from "next";
import { Fira_Code, Plus_Jakarta_Sans, Radio_Canada_Big } from "next/font/google";
import { PwaRegistrar } from "@/components/layout/PwaRegistrar";
import { CartProvider } from "@/features/cart/CartContext";
import "./globals.css";

const radioCanadaBig = Radio_Canada_Big({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-radio-canada-big",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-fira-code",
});

export const metadata: Metadata = {
  title: "Kopsika Platform — Koperasi Mahasiswa UNSIKA",
  description:
    "Toko daring kampus, portal anggota, kasir POS, manajemen inventaris, dan SHU Koperasi Mahasiswa Universitas Singaperbangsa Karawang.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kopsika UNSIKA",
  },
};

export const viewport: Viewport = {
  themeColor: "#B07D00",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${radioCanadaBig.variable} ${plusJakartaSans.variable} ${firaCode.variable}`}
    >
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-light-surface text-light-on-surface font-body antialiased">
        <PwaRegistrar />
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
