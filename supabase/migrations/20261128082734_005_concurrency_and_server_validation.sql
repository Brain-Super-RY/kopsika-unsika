ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_actor_idempotency
  ON public.orders (COALESCE(cashier_id, user_id), idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_online_order(
  p_items jsonb,
  p_payment_method text,
  p_pickup_note text,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_buyer_active boolean := false;
  v_idem_key text := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  v_existing public.orders%ROWTYPE;
  v_raw jsonb;
  v_item RECORD;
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

  SELECT is_active INTO v_buyer_active
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT COALESCE(v_buyer_active, false) THEN
    RAISE EXCEPTION 'Akun Anda sedang dinonaktifkan.';
  END IF;

  IF p_payment_method NOT IN ('QRIS', 'GoPay', 'OVO', 'DANA', 'ShopeePay') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang belanja tidak boleh kosong.';
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Maksimal 50 baris produk per transaksi.';
  END IF;

  IF v_idem_key IS NOT NULL AND length(v_idem_key) > 128 THEN
    RAISE EXCEPTION 'Idempotency key terlalu panjang.';
  END IF;

  IF v_idem_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('online_idem:' || v_user_id::text || ':' || v_idem_key));

    SELECT * INTO v_existing
    FROM public.orders
    WHERE user_id = v_user_id
      AND cashier_id IS NULL
      AND idempotency_key = v_idem_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing.id,
        'order_code', v_existing.order_code,
        'total_amount', v_existing.total_amount,
        'idempotent', true
      );
    END IF;
  END IF;

  FOR v_raw IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF NULLIF(TRIM(COALESCE(v_raw->>'product_id', '')), '') IS NULL THEN
      RAISE EXCEPTION 'product_id wajib diisi.';
    END IF;
    v_qty := COALESCE((v_raw->>'quantity')::integer, 0);
    IF v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Jumlah tiap produk harus antara 1 hingga 99.';
    END IF;
  END LOOP;

  v_order_code := 'KPS-' || to_char(timezone('Asia/Jakarta', now()), 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 3, '0');

  INSERT INTO public.orders (
    id, order_code, user_id, channel, status, payment_method, subtotal, total_amount, pickup_note, expires_at, idempotency_key
  ) VALUES (
    v_order_id, v_order_code, v_user_id, 'online', 'menunggu_pembayaran', p_payment_method, 0, 0, NULLIF(TRIM(COALESCE(p_pickup_note, '')), ''), now() + interval '15 minutes', v_idem_key
  );

  FOR v_item IN
    SELECT
      (elem->>'product_id')::uuid AS product_id,
      NULLIF(TRIM(COALESCE(elem->>'variant_label', '')), '') AS variant_label,
      SUM((elem->>'quantity')::integer)::integer AS qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY 1, 2
    ORDER BY 1 ASC, 2 ASC NULLS FIRST
  LOOP
    v_qty := v_item.qty;
    v_variant := v_item.variant_label;

    IF v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Total jumlah produk harus antara 1 hingga 99.';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = v_item.product_id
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
    'total_amount', v_subtotal,
    'idempotent', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_online_order(
  p_items jsonb,
  p_payment_method text,
  p_pickup_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.create_online_order(p_items, p_payment_method, p_pickup_note, NULL::text);
$$;

CREATE OR REPLACE FUNCTION public.create_pos_order(
  p_items jsonb,
  p_payment_method text,
  p_member_lookup text,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cashier_id uuid := auth.uid();
  v_role text := NULL;
  v_cashier_active boolean := false;
  v_idem_key text := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  v_existing public.orders%ROWTYPE;
  v_member_id uuid := NULL;
  v_member_name text := NULL;
  v_member_code text := NULL;
  v_member_role text := NULL;
  v_raw jsonb;
  v_item RECORD;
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
  IF v_cashier_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT role, is_active INTO v_role, v_cashier_active
  FROM public.profiles
  WHERE id = v_cashier_id;

  IF NOT COALESCE(v_cashier_active, false) OR v_role NOT IN ('kasir', 'admin') THEN
    RAISE EXCEPTION 'Hanya kasir atau admin aktif yang dapat membuat transaksi POS.';
  END IF;

  IF p_payment_method NOT IN ('Tunai', 'QRIS') THEN
    RAISE EXCEPTION 'Metode pembayaran POS harus Tunai atau QRIS.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar barang POS tidak boleh kosong.';
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Maksimal 50 baris produk per transaksi POS.';
  END IF;

  IF v_idem_key IS NOT NULL AND length(v_idem_key) > 128 THEN
    RAISE EXCEPTION 'Idempotency key terlalu panjang.';
  END IF;

  IF v_idem_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('pos_idem:' || v_cashier_id::text || ':' || v_idem_key));

    SELECT * INTO v_existing
    FROM public.orders
    WHERE cashier_id = v_cashier_id
      AND idempotency_key = v_idem_key
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.user_id IS NOT NULL THEN
        SELECT full_name, member_code INTO v_member_name, v_member_code
        FROM public.profiles
        WHERE id = v_existing.user_id;
      END IF;
      RETURN jsonb_build_object(
        'order_id', v_existing.id,
        'order_code', v_existing.order_code,
        'total_amount', v_existing.total_amount,
        'points_earned', v_existing.points_earned,
        'member_name', v_member_name,
        'member_code', v_member_code,
        'payment_method', v_existing.payment_method,
        'idempotent', true
      );
    END IF;
  END IF;

  FOR v_raw IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF NULLIF(TRIM(COALESCE(v_raw->>'product_id', '')), '') IS NULL THEN
      RAISE EXCEPTION 'product_id wajib diisi.';
    END IF;
    v_qty := COALESCE((v_raw->>'quantity')::integer, 0);
    IF v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Jumlah tiap barang harus antara 1 hingga 99.';
    END IF;
  END LOOP;

  IF v_lookup IS NOT NULL THEN
    SELECT id, full_name, member_code, role INTO v_member_id, v_member_name, v_member_code, v_member_role
    FROM public.profiles
    WHERE is_active = true
      AND (upper(member_code) = upper(v_lookup) OR nim = v_lookup)
    LIMIT 1;
  END IF;

  v_order_code := 'POS-' || to_char(timezone('Asia/Jakarta', now()), 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 3, '0');

  INSERT INTO public.orders (
    id, order_code, user_id, cashier_id, channel, status, payment_method, subtotal, total_amount, paid_at, idempotency_key
  ) VALUES (
    v_order_id, v_order_code, v_member_id, v_cashier_id, 'pos', 'selesai', p_payment_method, 0, 0, now(), v_idem_key
  );

  FOR v_item IN
    SELECT
      (elem->>'product_id')::uuid AS product_id,
      SUM((elem->>'quantity')::integer)::integer AS qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY 1
    ORDER BY 1 ASC
  LOOP
    v_qty := v_item.qty;
    IF v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Total jumlah barang harus antara 1 hingga 99.';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = v_item.product_id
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
    'payment_method', p_payment_method,
    'idempotent', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_pos_order(
  p_items jsonb,
  p_payment_method text,
  p_member_lookup text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.create_pos_order(p_items, p_payment_method, p_member_lookup, NULL::text);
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
  v_buyer_role text;
  v_points integer := 0;
  v_item RECORD;
  v_new_stock integer;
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

  IF v_order.status = 'menunggu_pembayaran' AND v_order.expires_at IS NOT NULL AND v_order.expires_at < now() THEN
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
      ORDER BY product_id ASC
    LOOP
      IF v_item.product_id IS NOT NULL THEN
        PERFORM 1 FROM public.products WHERE id = v_item.product_id FOR UPDATE;
        UPDATE public.products
        SET stock = stock + v_item.quantity, updated_at = now()
        WHERE id = v_item.product_id
        RETURNING stock INTO v_new_stock;

        INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, note)
        VALUES (v_item.product_id, v_item.quantity, COALESCE(v_new_stock, 0), 'cancel_restore', 'Kedaluwarsa #' || v_order.order_code);
      END IF;
    END LOOP;

    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'status', 'dibatalkan',
      'points_earned', 0,
      'expired', true
    );
  END IF;

  IF v_order.status = 'dibatalkan' THEN
    RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat dibayar.';
  END IF;

  IF v_order.status IN ('dibayar', 'diproses', 'siap_diambil', 'selesai') THEN
    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'status', v_order.status,
      'points_earned', v_order.points_earned,
      'expired', false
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
    'points_earned', v_order.points_earned + v_points,
    'expired', false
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
  v_role text := NULL;
  v_actor_active boolean := false;
  v_order public.orders%ROWTYPE;
  v_buyer_role text;
  v_item RECORD;
  v_points integer := 0;
  v_new_stock integer;
  v_old_rank integer;
  v_new_rank integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT role, is_active INTO v_role, v_actor_active
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT COALESCE(v_actor_active, false) OR v_role NOT IN ('kasir', 'admin') THEN
    RAISE EXCEPTION 'Hanya kasir atau admin aktif yang dapat memperbarui status pesanan.';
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

    IF v_order.status = 'menunggu_pembayaran' AND v_order.expires_at IS NOT NULL AND v_order.expires_at < now() THEN
      RAISE EXCEPTION 'Batas waktu pembayaran pesanan telah habis.';
    END IF;

    v_old_rank := CASE v_order.status
      WHEN 'menunggu_pembayaran' THEN 0
      WHEN 'dibayar' THEN 1
      WHEN 'diproses' THEN 2
      WHEN 'siap_diambil' THEN 3
      WHEN 'selesai' THEN 4
      ELSE -1
    END;

    v_new_rank := CASE p_new_status
      WHEN 'dibayar' THEN 1
      WHEN 'diproses' THEN 2
      WHEN 'siap_diambil' THEN 3
      WHEN 'selesai' THEN 4
      ELSE -1
    END;

    IF v_new_rank < v_old_rank THEN
      RAISE EXCEPTION 'Status pesanan tidak dapat dikembalikan ke tahap sebelumnya.';
    END IF;

    IF v_new_rank = v_old_rank THEN
      RETURN jsonb_build_object(
        'order_id', v_order.id,
        'status', v_order.status
      );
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
      ORDER BY product_id ASC
    LOOP
      IF v_item.product_id IS NOT NULL THEN
        PERFORM 1 FROM public.products WHERE id = v_item.product_id FOR UPDATE;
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

CREATE OR REPLACE FUNCTION public.admin_adjust_stock(
  p_product_id uuid,
  p_new_stock integer,
  p_new_min_stock integer,
  p_expected_stock integer DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := NULL;
  v_active boolean := false;
  v_prod public.products%ROWTYPE;
  v_delta integer;
  v_note text := COALESCE(NULLIF(TRIM(COALESCE(p_note, '')), ''), 'Penyesuaian stok admin');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT role, is_active INTO v_role, v_active
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT COALESCE(v_active, false) OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Hanya admin aktif yang dapat memperbarui stok.';
  END IF;

  IF p_new_stock < 0 OR p_new_min_stock < 0 THEN
    RAISE EXCEPTION 'Stok dan stok minimum tidak boleh negatif.';
  END IF;

  SELECT * INTO v_prod
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk tidak ditemukan.';
  END IF;

  IF p_expected_stock IS NOT NULL AND v_prod.stock <> p_expected_stock THEN
    RAISE EXCEPTION 'CONFLICT_STALE_STOCK: Stok % telah berubah di server (saat ini % unit). Muat ulang halaman sebelum menyimpan.', v_prod.name, v_prod.stock;
  END IF;

  v_delta := p_new_stock - v_prod.stock;

  UPDATE public.products
  SET stock = p_new_stock,
      min_stock = p_new_min_stock,
      updated_at = now()
  WHERE id = v_prod.id;

  IF v_delta <> 0 THEN
    INSERT INTO public.inventory_logs (product_id, change_qty, stock_after, reason, actor_id, note)
    VALUES (
      v_prod.id,
      v_delta,
      p_new_stock,
      CASE WHEN v_delta > 0 THEN 'restock' ELSE 'adjustment' END,
      v_uid,
      v_note
    );
  END IF;

  RETURN jsonb_build_object(
    'product_id', v_prod.id,
    'stock', p_new_stock,
    'min_stock', p_new_min_stock,
    'delta', v_delta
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

  PERFORM pg_advisory_xact_lock(hashtext('kopsika_shu:' || p_fiscal_year::text));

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
