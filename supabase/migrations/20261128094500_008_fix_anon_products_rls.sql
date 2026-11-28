ALTER POLICY products_select_policy ON public.products
  TO authenticated
  USING (is_active = true OR (SELECT public.current_user_role()) IN ('kasir', 'admin'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'products'
      AND policyname = 'products_anon_select_policy'
  ) THEN
    CREATE POLICY products_anon_select_policy ON public.products
      FOR SELECT
      TO anon
      USING (is_active = true);
  END IF;
END $$;
