/**
 * Konfigurasi Web App Manifest PWA (/manifest.webmanifest) agar Kopsika Platform dapat dipasang di perangkat mobile dan desktop.
 */
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kopsika UNSIKA — Koperasi Mahasiswa",
    short_name: "Kopsika",
    description:
      "Toko daring kampus, portal anggota, kasir POS, dan manajemen SHU Koperasi Mahasiswa UNSIKA.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF7EF",
    theme_color: "#B07D00",
    lang: "id",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
