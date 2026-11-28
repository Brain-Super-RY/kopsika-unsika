ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS qr_string text;
