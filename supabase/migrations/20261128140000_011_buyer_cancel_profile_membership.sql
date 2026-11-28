ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text;

CREATE TABLE IF NOT EXISTS public.membership_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  nim text NOT NULL,
  phone text,
  faculty text,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_membership_requests_one_pending_per_user
  ON public.membership_requests(user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_membership_requests_status_created
  ON public.membership_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_membership_requests_user_id
  ON public.membership_requests(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_membership_requests_reviewed_by
  ON public.membership_requests(reviewed_by);

ALTER TABLE public.membership_requests ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'membership_requests'
      AND policyname = 'membership_requests_select_policy'
  ) THEN
    CREATE POLICY "membership_requests_select_policy" ON public.membership_requests
      FOR SELECT USING (
        user_id = (SELECT auth.uid())
        OR (SELECT public.current_user_role()) = 'admin'
      );
  END IF;
END $$;

REVOKE ALL ON public.membership_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.membership_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_own_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_actor_active boolean := false;
  v_order public.orders%ROWTYPE;
  v_item RECORD;
  v_new_stock integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT is_active INTO v_actor_active
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT COALESCE(v_actor_active, false) THEN
    RAISE EXCEPTION 'Akun Anda sedang dinonaktifkan.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses untuk membatalkan pesanan ini.';
  END IF;

  IF v_order.status = 'dibatalkan' THEN
    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'status', 'dibatalkan',
      'already_cancelled', true
    );
  END IF;

  IF v_order.status <> 'menunggu_pembayaran' THEN
    RAISE EXCEPTION 'Hanya pesanan yang masih menunggu pembayaran yang dapat dibatalkan.';
  END IF;

  UPDATE public.orders
  SET status = 'dibatalkan', updated_at = now()
  WHERE id = v_order.id;

  UPDATE public.payments
  SET status = 'failed'
  WHERE order_id = v_order.id AND status = 'pending';

  FOR v_item IN
    SELECT product_id, quantity
    FROM public.order_items
    WHERE order_id = v_order.id
    ORDER BY product_id ASC
  LOOP
    IF v_item.product_id IS NOT NULL THEN
      PERFORM 1 FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      UPDATE public.products
      SET stock = stock + v_item.quantity, updated_at = now()
      WHERE id = v_item.product_id
      RETURNING stock INTO v_new_stock;

      INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, actor_id, note)
      VALUES (v_item.product_id, v_item.quantity, COALESCE(v_new_stock, 0), 'cancel_restore', v_uid, 'Batal Pembeli #' || v_order.order_code);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'status', 'dibatalkan',
    'already_cancelled', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_membership_request(
  p_nim text,
  p_phone text DEFAULT NULL,
  p_faculty text DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_full_name text;
  v_role text;
  v_active boolean := false;
  v_nim text := TRIM(COALESCE(p_nim, ''));
  v_phone text := NULLIF(TRIM(COALESCE(p_phone, '')), '');
  v_faculty text := NULLIF(TRIM(COALESCE(p_faculty, '')), '');
  v_note text := NULLIF(TRIM(COALESCE(p_note, '')), '');
  v_req_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT full_name, role, is_active
  INTO v_full_name, v_role, v_active
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT COALESCE(v_active, false) THEN
    RAISE EXCEPTION 'Akun Anda sedang dinonaktifkan.';
  END IF;

  IF v_role <> 'pelanggan' THEN
    RAISE EXCEPTION 'Akun Anda sudah memiliki status keanggotaan atau petugas.';
  END IF;

  IF length(v_nim) < 5 OR length(v_nim) > 30 THEN
    RAISE EXCEPTION 'NIM / NIDN wajib diisi (5-30 karakter).';
  END IF;

  IF v_phone IS NOT NULL AND length(v_phone) > 25 THEN
    RAISE EXCEPTION 'Nomor HP maksimal 25 karakter.';
  END IF;

  IF v_faculty IS NOT NULL AND length(v_faculty) > 100 THEN
    RAISE EXCEPTION 'Fakultas / Prodi maksimal 100 karakter.';
  END IF;

  IF v_note IS NOT NULL AND length(v_note) > 300 THEN
    RAISE EXCEPTION 'Catatan pengajuan maksimal 300 karakter.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.membership_requests
    WHERE user_id = v_uid AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Pengajuan keanggotaan Anda sedang menunggu verifikasi pengurus.';
  END IF;

  UPDATE public.profiles
  SET nim = v_nim,
      phone = COALESCE(v_phone, phone)
  WHERE id = v_uid;

  INSERT INTO public.membership_requests (user_id, full_name, nim, phone, faculty, note)
  VALUES (v_uid, v_full_name, v_nim, v_phone, v_faculty, v_note)
  RETURNING id INTO v_req_id;

  RETURN jsonb_build_object(
    'request_id', v_req_id,
    'status', 'pending'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.review_membership_request(
  p_request_id uuid,
  p_decision text,
  p_admin_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.current_user_role();
  v_req public.membership_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Hanya admin aktif yang dapat memverifikasi pengajuan keanggotaan.';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan verifikasi tidak valid.';
  END IF;

  SELECT * INTO v_req
  FROM public.membership_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengajuan keanggotaan tidak ditemukan.';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Pengajuan keanggotaan ini sudah diproses sebelumnya.';
  END IF;

  UPDATE public.membership_requests
  SET status = p_decision,
      admin_note = NULLIF(TRIM(COALESCE(p_admin_note, '')), ''),
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = v_req.id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles
    SET role = 'anggota',
        nim = COALESCE(NULLIF(TRIM(nim), ''), v_req.nim),
        phone = COALESCE(NULLIF(TRIM(phone), ''), v_req.phone)
    WHERE id = v_req.user_id AND role = 'pelanggan';
  END IF;

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'user_id', v_req.user_id,
    'status', p_decision
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cancel_own_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_own_order(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.submit_membership_request(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_membership_request(text, text, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.review_membership_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_membership_request(uuid, text, text) TO authenticated;
