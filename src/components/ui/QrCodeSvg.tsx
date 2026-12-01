"use client";

/**
 * Komponen perender QR Code SVG (menggunakan qrcode) untuk pembayaran QRIS serta tombol unduh QR sebagai PNG.
 */
import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCodeSvg({
  value,
  size = 208,
}: {
  value: string;
  size?: number;
}) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: size,
      color: {
        dark: "#1C1B19",
        light: "#FFFFFF",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-light-surface-container-low flex items-center justify-center text-body-sm text-light-on-surface-variant"
      >
        Memuat QR...
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="mx-auto [&>svg]:w-full [&>svg]:h-full"
      aria-label="Kode QR Pembayaran QRIS"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

export async function downloadQrPng(value: string, filename: string) {
  const dataUrl = await QRCode.toDataURL(value, {
    width: 512,
    margin: 2,
    color: { dark: "#1C1B19", light: "#FFFFFF" },
  });
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.click();
}
