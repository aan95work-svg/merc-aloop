DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customer_order_status') THEN
    CREATE TYPE customer_order_status AS ENUM (
      'pending_payment_review',
      'paid',
      'dispatched',
      'completed',
      'cancelled'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customer_order_payment_status') THEN
    CREATE TYPE customer_order_payment_status AS ENUM (
      'pending',
      'verified',
      'rejected'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customer_order_payment_method') THEN
    CREATE TYPE customer_order_payment_method AS ENUM (
      'bank_transfer',
      'usdt'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customer_order_allocation_status') THEN
    CREATE TYPE customer_order_allocation_status AS ENUM (
      'reserved',
      'released',
      'consumed'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.customer_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,

  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  customer_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reseller_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,

  status customer_order_status NOT NULL DEFAULT 'pending_payment_review',

  subtotal_usdt numeric(20,8) NOT NULL,
  delivery_charge_usdt numeric(20,8) NOT NULL DEFAULT 0,
  total_usdt numeric(20,8) NOT NULL,
  currency text NOT NULL DEFAULT 'USDT',

  recipient_name text NOT NULL,
  recipient_phone text NOT NULL,
  delivery_country_id uuid REFERENCES public.countries(id) ON DELETE RESTRICT,
  delivery_country_name text NOT NULL,
  street_address text NOT NULL,
  address_line_2 text,
  city text NOT NULL,
  state_province text,
  postal_code text,
  delivery_instructions text,

  idempotency_key text NOT NULL UNIQUE,

  paid_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,

  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  cancellation_reason text,

  settlement_ledger_transaction_id uuid UNIQUE
    REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT customer_orders_subtotal_positive
    CHECK (subtotal_usdt > 0),
  CONSTRAINT customer_orders_delivery_nonnegative
    CHECK (delivery_charge_usdt >= 0),
  CONSTRAINT customer_orders_total_positive
    CHECK (total_usdt > 0),
  CONSTRAINT customer_orders_total_matches
    CHECK (total_usdt = subtotal_usdt + delivery_charge_usdt)
);

CREATE INDEX IF NOT EXISTS customer_orders_customer_idx
  ON public.customer_orders(customer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS customer_orders_reseller_idx
  ON public.customer_orders(reseller_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS customer_orders_shop_idx
  ON public.customer_orders(shop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.customer_orders(id) ON DELETE RESTRICT,

  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  country_id uuid NOT NULL REFERENCES public.countries(id) ON DELETE RESTRICT,

  product_name_snapshot text NOT NULL,
  variant_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  destination_country_name_snapshot text NOT NULL,

  quantity integer NOT NULL,
  unit_price_usdt numeric(20,8) NOT NULL,
  line_total_usdt numeric(20,8) NOT NULL,

  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT customer_order_items_quantity_positive
    CHECK (quantity > 0),
  CONSTRAINT customer_order_items_price_positive
    CHECK (unit_price_usdt > 0),
  CONSTRAINT customer_order_items_total_positive
    CHECK (line_total_usdt > 0),
  CONSTRAINT customer_order_items_total_matches
    CHECK (line_total_usdt = quantity * unit_price_usdt)
);

CREATE INDEX IF NOT EXISTS customer_order_items_order_idx
  ON public.customer_order_items(order_id);

CREATE TABLE IF NOT EXISTS public.customer_order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE
    REFERENCES public.customer_orders(id) ON DELETE RESTRICT,

  payment_method customer_order_payment_method NOT NULL,
  status customer_order_payment_status NOT NULL DEFAULT 'pending',

  payment_reference text,
  payment_asset text,
  payment_network text,

  payment_amount numeric(20,8),
  payment_local_amount numeric(20,8),
  payment_local_currency text,
  exchange_rate_usdt numeric(20,8),
  amount_usdt numeric(20,8),

  proof_storage_path text NOT NULL,

  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  review_reason text,

  ledger_transaction_id uuid UNIQUE
    REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT customer_order_payments_amount_positive
    CHECK (payment_amount IS NULL OR payment_amount > 0),
  CONSTRAINT customer_order_payments_local_amount_positive
    CHECK (payment_local_amount IS NULL OR payment_local_amount > 0),
  CONSTRAINT customer_order_payments_exchange_rate_positive
    CHECK (exchange_rate_usdt IS NULL OR exchange_rate_usdt > 0),
  CONSTRAINT customer_order_payments_usdt_positive
    CHECK (amount_usdt IS NULL OR amount_usdt > 0)
);

CREATE INDEX IF NOT EXISTS customer_order_payments_status_idx
  ON public.customer_order_payments(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_order_stock_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  order_item_id uuid NOT NULL
    REFERENCES public.customer_order_items(id) ON DELETE RESTRICT,

  lot_id uuid NOT NULL
    REFERENCES public.reseller_entitlement_lots(id) ON DELETE RESTRICT,

  quantity integer NOT NULL,
  status customer_order_allocation_status NOT NULL DEFAULT 'reserved',

  reserve_movement_id uuid UNIQUE
    REFERENCES public.reseller_entitlement_movements(id) ON DELETE RESTRICT,

  release_movement_id uuid UNIQUE
    REFERENCES public.reseller_entitlement_movements(id) ON DELETE RESTRICT,

  consume_movement_id uuid UNIQUE
    REFERENCES public.reseller_entitlement_movements(id) ON DELETE RESTRICT,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT customer_order_allocations_quantity_positive
    CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS customer_order_allocations_item_idx
  ON public.customer_order_stock_allocations(order_item_id);

CREATE INDEX IF NOT EXISTS customer_order_allocations_lot_idx
  ON public.customer_order_stock_allocations(lot_id, status);

INSERT INTO public.financial_accounts (
  code,
  name,
  account_type,
  currency,
  is_system_account,
  is_active
)
VALUES (
  'CUSTOMER-ORDER-HELD-USDT',
  'Customer order funds held',
  'liability',
  'USDT',
  true,
  true
)
ON CONFLICT (code) DO NOTHING;