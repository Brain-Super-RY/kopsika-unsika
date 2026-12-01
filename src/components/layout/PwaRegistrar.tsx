"use client";

/**
 * Komponen client untuk mendaftarkan Service Worker (/sw.js) agar aplikasi mendukung instalasi PWA.
 */
import { useEffect } from "react";

export function PwaRegistrar() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      window.location.hostname === "127.0.0.1"
    ) {
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Ignore registration failure on unsupported/private contexts
    });
  }, []);

  return null;
}
