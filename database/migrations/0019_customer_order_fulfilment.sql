ALTER TYPE public.customer_order_status
ADD VALUE IF NOT EXISTS 'in_transit';

ALTER TABLE public.customer_orders
  ADD COLUMN IF NOT EXISTS courier_name text,
  ADD COLUMN IF NOT EXISTS tracking_number text,
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS dispatch_note text,
  ADD COLUMN IF NOT EXISTS in_transit_at timestamptz;
