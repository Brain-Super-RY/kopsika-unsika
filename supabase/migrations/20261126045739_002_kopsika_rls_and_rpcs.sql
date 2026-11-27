CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name text;
  v_nim text;
  v_code text;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(NEW.email, 'Anggota Kopsika'), '@', 1)
  );
  v_nim := NULLIF(TRIM(NEW.raw_user_meta_data->>'nim'), '');
  v_code := 'ANG-UNSIKA-' || lpad(nextval('public.member_code_seq')::text, 4, '0');

  INSERT INTO public.profiles (id, full_name, nim, member_code, role)
  VALUES (NEW.id, v_full_name, v_nim, v_code, 'anggota')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.current_user_role() <> 'admin' THEN
    NEW.role := OLD.role;
    NEW.points_balance := OLD.points_balance;
    NEW.member_code := OLD.member_code;
    NEW.is_active := OLD.is_active;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_prevent_profile_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shu_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shu_distributions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "products_select_policy" ON public.products
  FOR SELECT USING (is_active = true OR public.current_user_role() IN ('kasir', 'admin'));
CREATE POLICY "products_admin_insert" ON public.products
  FOR INSERT WITH CHECK (public.current_user_role() = 'admin');
CREATE POLICY "products_admin_update" ON public.products
  FOR UPDATE USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');
CREATE POLICY "products_admin_delete" ON public.products
  FOR DELETE USING (public.current_user_role() = 'admin');

CREATE POLICY "profiles_select_policy" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.current_user_role() IN ('kasir', 'admin'));
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.current_user_role() = 'admin')
  WITH CHECK (id = auth.uid() OR public.current_user_role() = 'admin');

CREATE POLICY "orders_select_policy" ON public.orders
  FOR SELECT USING (user_id = auth.uid() OR public.current_user_role() IN ('kasir', 'admin'));
CREATE POLICY "order_items_select_policy" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.user_id = auth.uid() OR public.current_user_role() IN ('kasir', 'admin'))
    )
  );

CREATE POLICY "point_ledger_select_policy" ON public.point_ledger
  FOR SELECT USING (user_id = auth.uid() OR public.current_user_role() = 'admin');
CREATE POLICY "shu_periods_select_policy" ON public.shu_periods
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "shu_distributions_select_policy" ON public.shu_distributions
  FOR SELECT USING (user_id = auth.uid() OR public.current_user_role() = 'admin');

CREATE OR REPLACE FUNCTION public.create_online_order(
  p_items jsonb,
  p_payment_method text,
  p_pickup_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_prod public.products%ROWTYPE;
  v_qty integer;
  v_variant text;
  v_subtotal integer := 0;
  v_line_total integer;
  v_order_id uuid := gen_random_uuid();
  v_order_code text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu untuk membuat pesanan.';
  END IF;

  IF p_payment_method NOT IN ('QRIS', 'GoPay', 'OVO', 'DANA', 'ShopeePay') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang belanja tidak boleh kosong.';
  END IF;

  v_order_code := 'KPS-' || to_char(timezone('Asia/Jakarta', now()), 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 3, '0');

  INSERT INTO public.orders (
    id, order_code, user_id, channel, status, payment_method, subtotal, total_amount, pickup_note, expires_at
  ) VALUES (
    v_order_id, v_order_code, v_user_id, 'online', 'menunggu_pembayaran', p_payment_method, 0, 0, NULLIF(TRIM(COALESCE(p_pickup_note, '')), ''), now() + interval '15 minutes'
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    v_variant := NULLIF(TRIM(COALESCE(v_item->>'variant_label', '')), '');

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah produk harus minimal 1.';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
    FOR UPDATE;

    IF NOT FOUND OR NOT v_prod.is_active THEN
      RAISE EXCEPTION 'Produk tidak ditemukan atau sudah tidak aktif.';
    END IF;

    IF NOT v_prod.is_preorder AND v_prod.stock < v_qty THEN
      RAISE EXCEPTION 'Stok % tidak mencukupi (tersisa %).', v_prod.name, v_prod.stock;
    END IF;

    UPDATE public.products
    SET stock = GREATEST(stock - v_qty, 0), updated_at = now()
    WHERE id = v_prod.id;

    v_line_total := v_prod.price * v_qty;
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.order_items (
      order_id, product_id, product_name, product_sku, variant_label, quantity, unit_price, subtotal, is_preorder
    ) VALUES (
      v_order_id, v_prod.id, v_prod.name, v_prod.sku, v_variant, v_qty, v_prod.price, v_line_total, v_prod.is_preorder
    );
  END LOOP;

  UPDATE public.orders
  SET subtotal = v_subtotal, total_amount = v_subtotal, updated_at = now()
  WHERE id = v_order_id;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_code', v_order_code,
    'total_amount', v_subtotal
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_order_payment(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.current_user_role();
  v_order public.orders%ROWTYPE;
  v_points integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.user_id <> v_uid AND v_role NOT IN ('kasir', 'admin') THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses untuk mengonfirmasi pesanan ini.';
  END IF;

  IF v_order.status = 'dibatalkan' THEN
    RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat dibayar.';
  END IF;

  IF v_order.status IN ('dibayar', 'diproses', 'siap_diambil', 'selesai') THEN
    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'status', v_order.status,
      'points_earned', v_order.points_earned
    );
  END IF;

  IF v_order.user_id IS NOT NULL AND v_order.points_earned = 0 THEN
    v_points := floor(v_order.total_amount / 10000)::integer;
  END IF;

  UPDATE public.orders
  SET status = 'dibayar',
      paid_at = COALESCE(paid_at, now()),
      points_earned = v_order.points_earned + v_points,
      updated_at = now()
  WHERE id = v_order.id;

  IF v_points > 0 AND v_order.user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET points_balance = points_balance + v_points
    WHERE id = v_order.user_id;

    INSERT INTO public.point_ledger (user_id, order_id, points, description)
    VALUES (v_order.user_id, v_order.id, v_points, 'Belanja #' || v_order.order_code);
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'status', 'dibayar',
    'points_earned', v_order.points_earned + v_points
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_pos_order(
  p_items jsonb,
  p_payment_method text,
  p_member_lookup text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cashier_id uuid := auth.uid();
  v_role text := public.current_user_role();
  v_member_id uuid := NULL;
  v_member_name text := NULL;
  v_member_code text := NULL;
  v_item jsonb;
  v_prod public.products%ROWTYPE;
  v_qty integer;
  v_subtotal integer := 0;
  v_line_total integer;
  v_points integer := 0;
  v_order_id uuid := gen_random_uuid();
  v_order_code text;
  v_lookup text := NULLIF(TRIM(COALESCE(p_member_lookup, '')), '');
BEGIN
  IF v_cashier_id IS NULL OR v_role NOT IN ('kasir', 'admin') THEN
    RAISE EXCEPTION 'Hanya kasir atau admin yang dapat membuat transaksi POS.';
  END IF;

  IF p_payment_method NOT IN ('Tunai', 'QRIS') THEN
    RAISE EXCEPTION 'Metode pembayaran POS harus Tunai atau QRIS.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar barang POS tidak boleh kosong.';
  END IF;

  IF v_lookup IS NOT NULL THEN
    SELECT id, full_name, member_code INTO v_member_id, v_member_name, v_member_code
    FROM public.profiles
    WHERE is_active = true
      AND (upper(member_code) = upper(v_lookup) OR nim = v_lookup)
    LIMIT 1;
  END IF;

  v_order_code := 'POS-' || to_char(timezone('Asia/Jakarta', now()), 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 3, '0');

  INSERT INTO public.orders (
    id, order_code, user_id, cashier_id, channel, status, payment_method, subtotal, total_amount, paid_at
  ) VALUES (
    v_order_id, v_order_code, v_member_id, v_cashier_id, 'pos', 'selesai', p_payment_method, 0, 0, now()
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah barang harus minimal 1.';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
    FOR UPDATE;

    IF NOT FOUND OR NOT v_prod.is_active THEN
      RAISE EXCEPTION 'Produk tidak ditemukan atau tidak aktif.';
    END IF;

    IF NOT v_prod.is_preorder AND v_prod.stock < v_qty THEN
      RAISE EXCEPTION 'Stok % tidak mencukupi (tersisa %).', v_prod.name, v_prod.stock;
    END IF;

    UPDATE public.products
    SET stock = GREATEST(stock - v_qty, 0), updated_at = now()
    WHERE id = v_prod.id;

    v_line_total := v_prod.price * v_qty;
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.order_items (
      order_id, product_id, product_name, product_sku, quantity, unit_price, subtotal, is_preorder
    ) VALUES (
      v_order_id, v_prod.id, v_prod.name, v_prod.sku, v_qty, v_prod.price, v_line_total, v_prod.is_preorder
    );
  END LOOP;

  IF v_member_id IS NOT NULL THEN
    v_points := floor(v_subtotal / 10000)::integer;
  END IF;

  UPDATE public.orders
  SET subtotal = v_subtotal,
      total_amount = v_subtotal,
      points_earned = v_points,
      updated_at = now()
  WHERE id = v_order_id;

  IF v_points > 0 AND v_member_id IS NOT NULL THEN
    UPDATE public.profiles
    SET points_balance = points_balance + v_points
    WHERE id = v_member_id;

    INSERT INTO public.point_ledger (user_id, order_id, points, description)
    VALUES (v_member_id, v_order_id, v_points, 'Belanja POS #' || v_order_code);
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_code', v_order_code,
    'total_amount', v_subtotal,
    'points_earned', v_points,
    'member_name', v_member_name,
    'member_code', v_member_code,
    'payment_method', p_payment_method
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_order_status(
  p_order_id uuid,
  p_new_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.current_user_role();
  v_order public.orders%ROWTYPE;
  v_item RECORD;
  v_points integer := 0;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('kasir', 'admin') THEN
    RAISE EXCEPTION 'Hanya kasir atau admin yang dapat memperbarui status pesanan.';
  END IF;

  IF p_new_status NOT IN ('dibayar', 'diproses', 'siap_diambil', 'selesai', 'dibatalkan') THEN
    RAISE EXCEPTION 'Status pesanan tidak valid.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF p_new_status = 'dibatalkan' THEN
    IF v_order.status <> 'dibatalkan' THEN
      FOR v_item IN SELECT product_id, quantity FROM public.order_items WHERE order_id = v_order.id
      LOOP
        IF v_item.product_id IS NOT NULL THEN
          UPDATE public.products
          SET stock = stock + v_item.quantity, updated_at = now()
          WHERE id = v_item.product_id;
        END IF;
      END LOOP;

      IF v_order.points_earned > 0 AND v_order.user_id IS NOT NULL THEN
        UPDATE public.profiles
        SET points_balance = GREATEST(points_balance - v_order.points_earned, 0)
        WHERE id = v_order.user_id;

        INSERT INTO public.point_ledger (user_id, order_id, points, description)
        VALUES (v_order.user_id, v_order.id, -v_order.points_earned, 'Pembatalan #' || v_order.order_code);
      END IF;

      UPDATE public.orders
      SET status = 'dibatalkan', points_earned = 0, updated_at = now()
      WHERE id = v_order.id;
    END IF;
  ELSE
    IF v_order.status = 'dibatalkan' THEN
      RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat dilanjutkan.';
    END IF;

    IF v_order.status = 'menunggu_pembayaran' AND v_order.user_id IS NOT NULL AND v_order.points_earned = 0 THEN
      v_points := floor(v_order.total_amount / 10000)::integer;
      IF v_points > 0 THEN
        UPDATE public.profiles
        SET points_balance = points_balance + v_points
        WHERE id = v_order.user_id;

        INSERT INTO public.point_ledger (user_id, order_id, points, description)
        VALUES (v_order.user_id, v_order.id, v_points, 'Belanja #' || v_order.order_code);
      END IF;
    END IF;

    UPDATE public.orders
    SET status = p_new_status,
        paid_at = COALESCE(paid_at, now()),
        points_earned = v_order.points_earned + v_points,
        cashier_id = COALESCE(cashier_id, v_uid),
        updated_at = now()
    WHERE id = v_order.id;
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'status', p_new_status
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.calculate_and_distribute_shu(
  p_fiscal_year integer,
  p_total_pool integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.current_user_role();
  v_grand_total integer := 0;
  v_period_id uuid;
  v_sum_allocated integer := 0;
  v_remainder integer := 0;
  v_top_dist_id uuid;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Hanya admin pengurus yang dapat menghitung dan membagikan SHU.';
  END IF;

  IF p_total_pool < 0 THEN
    RAISE EXCEPTION 'Total dana SHU tidak boleh negatif.';
  END IF;

  SELECT COALESCE(SUM(o.total_amount), 0)::integer INTO v_grand_total
  FROM public.orders o
  JOIN public.profiles p ON p.id = o.user_id
  WHERE p.is_active = true
    AND p.role = 'anggota'
    AND o.status IN ('dibayar', 'diproses', 'siap_diambil', 'selesai')
    AND EXTRACT(YEAR FROM timezone('Asia/Jakarta', o.created_at))::integer = p_fiscal_year;

  INSERT INTO public.shu_periods (fiscal_year, total_pool, total_member_transactions, distributed_at, created_by)
  VALUES (p_fiscal_year, p_total_pool, v_grand_total, now(), v_uid)
  ON CONFLICT (fiscal_year) DO UPDATE
    SET total_pool = EXCLUDED.total_pool,
        total_member_transactions = EXCLUDED.total_member_transactions,
        distributed_at = now(),
        created_by = v_uid
  RETURNING id INTO v_period_id;

  INSERT INTO public.shu_distributions (
    period_id, fiscal_year, user_id, member_total_transactions, share_ratio, shu_amount
  )
  SELECT
    v_period_id,
    p_fiscal_year,
    p.id,
    COALESCE(SUM(o.total_amount), 0)::integer AS member_tx,
    CASE WHEN v_grand_total > 0 THEN ROUND(COALESCE(SUM(o.total_amount), 0)::numeric / v_grand_total::numeric, 6) ELSE 0 END,
    CASE WHEN v_grand_total > 0 THEN floor((COALESCE(SUM(o.total_amount), 0)::numeric / v_grand_total::numeric) * p_total_pool::numeric)::integer ELSE 0 END
  FROM public.profiles p
  LEFT JOIN public.orders o
    ON o.user_id = p.id
    AND o.status IN ('dibayar', 'diproses', 'siap_diambil', 'selesai')
    AND EXTRACT(YEAR FROM timezone('Asia/Jakarta', o.created_at))::integer = p_fiscal_year
  WHERE p.is_active = true AND p.role = 'anggota'
  GROUP BY p.id
  ON CONFLICT (fiscal_year, user_id) DO UPDATE
    SET period_id = EXCLUDED.period_id,
        member_total_transactions = EXCLUDED.member_total_transactions,
        share_ratio = EXCLUDED.share_ratio,
        shu_amount = EXCLUDED.shu_amount;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_grand_total > 0 AND p_total_pool > 0 THEN
    SELECT COALESCE(SUM(shu_amount), 0)::integer INTO v_sum_allocated
    FROM public.shu_distributions
    WHERE fiscal_year = p_fiscal_year;

    v_remainder := p_total_pool - v_sum_allocated;
    IF v_remainder > 0 THEN
      SELECT id INTO v_top_dist_id
      FROM public.shu_distributions
      WHERE fiscal_year = p_fiscal_year
      ORDER BY member_total_transactions DESC, created_at ASC
      LIMIT 1;

      IF v_top_dist_id IS NOT NULL THEN
        UPDATE public.shu_distributions
        SET shu_amount = shu_amount + v_remainder
        WHERE id = v_top_dist_id;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'period_id', v_period_id,
    'fiscal_year', p_fiscal_year,
    'total_pool', p_total_pool,
    'total_member_transactions', v_grand_total,
    'members_count', v_count
  );
END;
$$;
