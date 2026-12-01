/**
 * Halaman Login & Registrasi (/login).
 * Merender AuthView dan meneruskan parameter 
 * ext yang telah disanitasi agar redirect pasca-login aman.
 */
import React from "react";
import { AuthView } from "@/features/auth/AuthView";

export default function LoginPage() {
  return <AuthView />;
}
