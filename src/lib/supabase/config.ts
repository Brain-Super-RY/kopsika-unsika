// Public client-side Supabase configuration (publishable key only — never store secret keys here).
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://ucuwzflmzglwhkifnbqe.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_9Nj4dpAudQ8QE98abuTi7A_IyVZjUxO";
