CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_method text NOT NULL,
  gateway_ref text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  change_qty integer NOT NULL,
  stock_after integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('sale_online', 'sale_pos', 'restock', 'adjustment', 'cancel_restore')),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_created ON public.inventory_logs(product_id, created_at DESC);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payments_select_policy" ON public.payments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.user_id = auth.uid() OR public.current_user_role() IN ('kasir', 'admin'))
    )
  );

CREATE POLICY "inventory_logs_select_policy" ON public.inventory_logs
  FOR SELECT USING (public.current_user_role() IN ('kasir', 'admin'));

CREATE POLICY "inventory_logs_admin_insert" ON public.inventory_logs
  FOR INSERT WITH CHECK (public.current_user_role() = 'admin');

CREATE OR REPLACE FUNCTION public.expire_unpaid_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_new_stock integer;
  v_count integer := 0;
BEGIN
  FOR v_order IN
    SELECT id, order_code
    FROM public.orders
    WHERE status = 'menunggu_pembayaran'
      AND expires_at IS NOT NULL
      AND expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.orders
    SET status = 'dibatalkan', updated_at = now()
    WHERE id = v_order.id;

    UPDATE public.payments
    SET status = 'expired'
    WHERE order_id = v_order.id AND status = 'pending';

    FOR v_item IN
      SELECT product_id, quantity
      FROM public.order_items
      WHERE order_id = v_order.id
    LOOP
      IF v_item.product_id IS NOT NULL THEN
        UPDATE public.products
        SET stock = stock + v_item.quantity, updated_at = now()
        WHERE id = v_item.product_id
        RETURNING stock INTO v_new_stock;

        INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, note)
        VALUES (v_item.product_id, v_item.quantity, COALESCE(v_new_stock, 0), 'cancel_restore', 'Kedaluwarsa #' || v_order.order_code);
      END IF;
    END LOOP;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_adjust_member_points(
  p_user_id uuid,
  p_delta integer,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.current_user_role();
  v_new_balance integer;
  v_desc text;
BEGIN
  IF auth.uid() IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Hanya admin yang dapat menyesuaikan poin anggota.';
  END IF;

  IF p_delta = 0 THEN
    RAISE EXCEPTION 'Perubahan poin tidak boleh 0.';
  END IF;

  UPDATE public.profiles
  SET points_balance = GREATEST(points_balance + p_delta, 0)
  WHERE id = p_user_id
  RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anggota tidak ditemukan.';
  END IF;

  v_desc := COALESCE(NULLIF(TRIM(COALESCE(p_reason, '')), ''), 'Penyesuaian Poin Admin');
  INSERT INTO public.point_ledger (user_id, points, description)
  VALUES (p_user_id, p_delta, v_desc);

  RETURN jsonb_build_object(
    'user_id', p_user_id,
    'points_balance', v_new_balance
  );
END;
$$;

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
  v_new_stock integer;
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
    WHERE id = v_prod.id
    RETURNING stock INTO v_new_stock;

    INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, actor_id, note)
    VALUES (v_prod.id, -v_qty, v_new_stock, 'sale_online', v_user_id, 'Pesanan #' || v_order_code);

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

  INSERT INTO public.payments (order_id, payment_method, gateway_ref, status)
  VALUES (v_order_id, p_payment_method, 'SIM-' || v_order_code, 'pending');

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

  UPDATE public.payments
  SET status = 'paid', paid_at = COALESCE(paid_at, now())
  WHERE order_id = v_order.id AND status = 'pending';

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
  v_new_stock integer;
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
    WHERE id = v_prod.id
    RETURNING stock INTO v_new_stock;

    INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, actor_id, note)
    VALUES (v_prod.id, -v_qty, v_new_stock, 'sale_pos', v_cashier_id, 'POS #' || v_order_code);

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

  INSERT INTO public.payments (order_id, payment_method, gateway_ref, status, paid_at)
  VALUES (v_order_id, p_payment_method, 'POS-' || v_order_code, 'paid', now());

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
  v_new_stock integer;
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
          WHERE id = v_item.product_id
          RETURNING stock INTO v_new_stock;

          INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, actor_id, note)
          VALUES (v_item.product_id, v_item.quantity, COALESCE(v_new_stock, 0), 'cancel_restore', v_uid, 'Batal #' || v_order.order_code);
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

      UPDATE public.payments
      SET status = 'failed'
      WHERE order_id = v_order.id AND status = 'pending';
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

    UPDATE public.payments
    SET status = 'paid', paid_at = COALESCE(paid_at, now())
    WHERE order_id = v_order.id AND status = 'pending';
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'status', p_new_status
  );
END;
$$;
