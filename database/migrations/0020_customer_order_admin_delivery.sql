-- Add the admin-confirmed delivery state.
-- Customer confirmation remains responsible for final settlement.

ALTER TYPE public.customer_order_status
ADD VALUE IF NOT EXISTS 'delivered';