CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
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
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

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

CREATE OR REPLACE FUNCTION public.confirm_order_payment(p_order_id uuid)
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
  v_points integer := 0;
  v_item RECORD;
  v_new_stock integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT role, is_active INTO v_role, v_actor_active
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT COALESCE(v_actor_active, false) THEN
    RAISE EXCEPTION 'Akun Anda sedang dinonaktifkan.';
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

ALTER POLICY "profiles_select_policy" ON public.profiles
  USING (id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) IN ('kasir', 'admin'));
ALTER POLICY "profiles_update_own" ON public.profiles
  USING (id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) = 'admin')
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) = 'admin');

ALTER POLICY "products_select_policy" ON public.products
  USING (is_active = true OR (SELECT public.current_user_role()) IN ('kasir', 'admin'));
ALTER POLICY "products_admin_insert" ON public.products
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');
ALTER POLICY "products_admin_update" ON public.products
  USING ((SELECT public.current_user_role()) = 'admin')
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');
ALTER POLICY "products_admin_delete" ON public.products
  USING ((SELECT public.current_user_role()) = 'admin');

ALTER POLICY "orders_select_policy" ON public.orders
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) IN ('kasir', 'admin'));

ALTER POLICY "order_items_select_policy" ON public.order_items
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.user_id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) IN ('kasir', 'admin'))
    )
  );

ALTER POLICY "payments_select_policy" ON public.payments
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.user_id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) IN ('kasir', 'admin'))
    )
  );

ALTER POLICY "inventory_logs_select_policy" ON public.inventory_logs
  USING ((SELECT public.current_user_role()) IN ('kasir', 'admin'));
ALTER POLICY "inventory_logs_admin_insert" ON public.inventory_logs
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

ALTER POLICY "point_ledger_select_policy" ON public.point_ledger
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) = 'admin');

ALTER POLICY "shu_periods_select_policy" ON public.shu_periods
  USING ((SELECT auth.uid()) IS NOT NULL);

ALTER POLICY "shu_distributions_select_policy" ON public.shu_distributions
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.current_user_role()) = 'admin');

CREATE INDEX IF NOT EXISTS idx_inventory_logs_actor_id ON public.inventory_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_cashier_id ON public.orders(cashier_id);
CREATE INDEX IF NOT EXISTS idx_point_ledger_order_id ON public.point_ledger(order_id);
CREATE INDEX IF NOT EXISTS idx_shu_distributions_period_id ON public.shu_distributions(period_id);
CREATE INDEX IF NOT EXISTS idx_shu_distributions_user_id ON public.shu_distributions(user_id);
CREATE INDEX IF NOT EXISTS idx_shu_periods_created_by ON public.shu_periods(created_by);
CREATE INDEX IF NOT EXISTS idx_orders_unpaid_expires ON public.orders(expires_at)
  WHERE status = 'menunggu_pembayaran' AND expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_nim ON public.profiles(nim) WHERE nim IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_member_code_upper ON public.profiles(upper(member_code));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_points_nonneg') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_points_nonneg CHECK (points_balance >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_amounts_nonneg') THEN
    ALTER TABLE public.orders ADD CONSTRAINT chk_orders_amounts_nonneg CHECK (subtotal >= 0 AND total_amount >= 0 AND points_earned >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shu_dist_bounds') THEN
    ALTER TABLE public.shu_distributions ADD CONSTRAINT chk_shu_dist_bounds CHECK (share_ratio >= 0 AND share_ratio <= 1 AND shu_amount >= 0 AND member_total_transactions >= 0);
  END IF;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.products TO anon;
GRANT SELECT ON public.products, public.profiles, public.orders, public.order_items, public.payments, public.inventory_logs, public.point_ledger, public.shu_periods, public.shu_distributions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT UPDATE ON public.profiles TO authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_online_order(jsonb, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_online_order(jsonb, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_pos_order(jsonb, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_pos_order(jsonb, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_order_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.expire_unpaid_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_member_points(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_stock(uuid, integer, integer, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_and_distribute_shu(integer, integer) TO authenticated;
