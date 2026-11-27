ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('pelanggan', 'anggota', 'kasir', 'admin'));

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
  v_buyer_role text;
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
    SELECT role INTO v_buyer_role FROM public.profiles WHERE id = v_order.user_id;
    IF v_buyer_role = 'anggota' THEN
      v_points := floor(v_order.total_amount / 10000)::integer;
    END IF;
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
  v_buyer_role text;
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
      SELECT role INTO v_buyer_role FROM public.profiles WHERE id = v_order.user_id;
      IF v_buyer_role = 'anggota' THEN
        v_points := floor(v_order.total_amount / 10000)::integer;
        IF v_points > 0 THEN
          UPDATE public.profiles
          SET points_balance = points_balance + v_points
          WHERE id = v_order.user_id;

          INSERT INTO public.point_ledger (user_id, order_id, points, description)
          VALUES (v_order.user_id, v_order.id, v_points, 'Belanja #' || v_order.order_code);
        END IF;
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
  v_member_role text := NULL;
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
    SELECT id, full_name, member_code, role INTO v_member_id, v_member_name, v_member_code, v_member_role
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

  IF v_member_id IS NOT NULL AND v_member_role = 'anggota' THEN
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
