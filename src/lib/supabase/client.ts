/**
 * Membuat Supabase client untuk komponen browser ("use client").
 * Menggunakan publishable/anon key sehingga seluruh akses tetap tunduk pada RLS.
 */
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

export function createClient() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
}
