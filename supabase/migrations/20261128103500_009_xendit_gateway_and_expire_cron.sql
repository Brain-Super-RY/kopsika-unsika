ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'simulation',
  ADD COLUMN IF NOT EXISTS invoice_url text;

CREATE OR REPLACE FUNCTION public.expire_unpaid_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_actor_active boolean := false;
  v_order RECORD;
  v_item RECORD;
  v_new_stock integer;
  v_count integer := 0;
BEGIN
  IF current_user <> 'postgres' AND current_setting('role', true) <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Autentikasi diperlukan.';
    END IF;
    SELECT is_active INTO v_actor_active FROM public.profiles WHERE id = auth.uid();
    IF NOT COALESCE(v_actor_active, false) THEN
      RAISE EXCEPTION 'Akun Anda sedang dinonaktifkan.';
    END IF;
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
$function$;

CREATE OR REPLACE FUNCTION public.webhook_handle_order_payment(
  p_order_id uuid,
  p_status text,
  p_gateway_ref text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_buyer_role text;
  v_points integer := 0;
  v_item RECORD;
  v_new_stock integer;
BEGIN
  IF p_status NOT IN ('paid', 'expired') THEN
    RAISE EXCEPTION 'Status webhook tidak valid.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF p_status = 'paid' THEN
    IF v_order.status IN ('dibayar', 'diproses', 'siap_diambil', 'selesai') THEN
      RETURN jsonb_build_object(
        'order_id', v_order.id,
        'order_code', v_order.order_code,
        'status', v_order.status,
        'points_earned', v_order.points_earned,
        'already_paid', true
      );
    END IF;

    IF v_order.status = 'dibatalkan' THEN
      RETURN jsonb_build_object(
        'order_id', v_order.id,
        'order_code', v_order.order_code,
        'status', 'dibatalkan',
        'ignored', true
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
    SET status = 'paid',
        paid_at = COALESCE(paid_at, now()),
        gateway_ref = COALESCE(NULLIF(trim(p_gateway_ref), ''), gateway_ref)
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
      'already_paid', false
    );
  END IF;

  -- p_status = 'expired'
  IF v_order.status = 'menunggu_pembayaran' THEN
    UPDATE public.orders
    SET status = 'dibatalkan', updated_at = now()
    WHERE id = v_order.id;

    UPDATE public.payments
    SET status = 'expired',
        gateway_ref = COALESCE(NULLIF(trim(p_gateway_ref), ''), gateway_ref)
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

        INSERT INTO public.inventory_logs (product_id, order_id, change_qty, stock_after, reason, note)
        VALUES (v_item.product_id, v_order.id, v_item.quantity, COALESCE(v_new_stock, 0), 'cancel_restore', 'Kedaluwarsa Gateway #' || v_order.order_code);
      END IF;
    END LOOP;

    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'status', 'dibatalkan',
      'expired', true
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'status', v_order.status,
    'ignored', true
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.webhook_handle_order_payment(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_handle_order_payment(uuid, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.expire_unpaid_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_unpaid_orders() TO authenticated, service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'kopsika-expire-unpaid-orders'
  ) THEN
    PERFORM cron.schedule(
      'kopsika-expire-unpaid-orders',
      '* * * * *',
      'SELECT public.expire_unpaid_orders();'
    );
  END IF;
END $$;
