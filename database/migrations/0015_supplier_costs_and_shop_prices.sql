-- MercaLoop migration 0015
-- Confidential supplier costs and reseller shop selling prices.

CREATE TABLE IF NOT EXISTS public.supplier_cost_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  product_variant_id uuid NOT NULL
    REFERENCES public.product_variants(id) ON DELETE RESTRICT,

  supplier_name text NOT NULL,
  quoted_amount numeric(20,8) NOT NULL,
  currency_code text NOT NULL,
  usd_equivalent numeric(20,8) NOT NULL,

  quote_date date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date,

  source_reference text,
  source_url text,
  notes text,

  recorded_by uuid
    REFERENCES public.profiles(id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT supplier_cost_quotes_amount_positive
    CHECK (quoted_amount > 0),

  CONSTRAINT supplier_cost_quotes_usd_positive
    CHECK (usd_equivalent > 0),

  CONSTRAINT supplier_cost_quotes_currency_code
    CHECK (currency_code ~ '^[A-Z]{3}$'),

  CONSTRAINT supplier_cost_quotes_valid_dates
    CHECK (valid_until IS NULL OR valid_until >= quote_date)
);

CREATE INDEX IF NOT EXISTS supplier_cost_quotes_variant_date_idx
  ON public.supplier_cost_quotes (product_variant_id, quote_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS supplier_cost_quotes_supplier_idx
  ON public.supplier_cost_quotes (supplier_name);


CREATE TABLE IF NOT EXISTS public.shop_product_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  shop_id uuid NOT NULL
    REFERENCES public.shops(id) ON DELETE RESTRICT,

  product_variant_id uuid NOT NULL
    REFERENCES public.product_variants(id) ON DELETE RESTRICT,

  country_id uuid NOT NULL
    REFERENCES public.countries(id) ON DELETE RESTRICT,

  selling_price_usdt numeric(20,8) NOT NULL,

  created_by uuid
    REFERENCES public.profiles(id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT shop_product_prices_positive
    CHECK (selling_price_usdt > 0),

  CONSTRAINT shop_product_prices_shop_variant_country_unique
    UNIQUE (shop_id, product_variant_id, country_id)
);

CREATE INDEX IF NOT EXISTS shop_product_prices_variant_country_idx
  ON public.shop_product_prices (product_variant_id, country_id);


INSERT INTO public.permissions (
  name,
  permission_key,
  description
)
VALUES (
  'Manage supplier costs',
  'catalogue.supplier_cost.manage',
  'View and record confidential supplier quotations and cost history.'
)
ON CONFLICT (permission_key) DO NOTHING;


INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'super_admin'
  AND p.permission_key = 'catalogue.supplier_cost.manage'
ON CONFLICT (role_id, permission_id) DO NOTHING;
