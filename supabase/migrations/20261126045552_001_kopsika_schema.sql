CREATE SEQUENCE IF NOT EXISTS public.member_code_seq START WITH 600 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.order_code_seq START WITH 200 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  nim text,
  member_code text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'anggota' CHECK (role IN ('anggota', 'kasir', 'admin')),
  points_balance integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  category text NOT NULL CHECK (category IN ('ATK', 'Merchandise', 'Kebutuhan Kuliah')),
  description text NOT NULL DEFAULT '',
  price integer NOT NULL CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock integer NOT NULL DEFAULT 10 CHECK (min_stock >= 0),
  is_preorder boolean NOT NULL DEFAULT false,
  preorder_estimate text,
  image_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text UNIQUE NOT NULL,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cashier_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('online', 'pos')),
  status text NOT NULL CHECK (status IN ('menunggu_pembayaran', 'dibayar', 'diproses', 'siap_diambil', 'selesai', 'dibatalkan')),
  payment_method text NOT NULL CHECK (payment_method IN ('QRIS', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'Tunai')),
  subtotal integer NOT NULL DEFAULT 0,
  total_amount integer NOT NULL DEFAULT 0,
  pickup_note text,
  points_earned integer NOT NULL DEFAULT 0,
  paid_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  product_sku text NOT NULL,
  variant_label text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price integer NOT NULL CHECK (unit_price >= 0),
  subtotal integer NOT NULL CHECK (subtotal >= 0),
  is_preorder boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.point_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  points integer NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shu_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year integer UNIQUE NOT NULL,
  total_pool integer NOT NULL CHECK (total_pool >= 0),
  total_member_transactions integer NOT NULL DEFAULT 0,
  distributed_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.shu_distributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.shu_periods(id) ON DELETE CASCADE,
  fiscal_year integer NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_total_transactions integer NOT NULL DEFAULT 0,
  share_ratio numeric(10,6) NOT NULL DEFAULT 0,
  shu_amount integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fiscal_year, user_id)
);

CREATE INDEX IF NOT EXISTS idx_products_category_active ON public.products(category, is_active);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON public.orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_channel ON public.orders(status, channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_point_ledger_user_created ON public.point_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shu_distributions_year_user ON public.shu_distributions(fiscal_year, user_id);
