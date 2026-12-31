-- MercaLoop customer order permissions
-- Only Super Admin can review customer payments.

INSERT INTO public.permissions (
  name,
  permission_key,
  description
)
VALUES (
  'Review customer order payments',
  'customer_order.payment.review',
  'Verify or reject customer payments and manage payment review decisions.'
)
ON CONFLICT (permission_key) DO NOTHING;

INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'super_admin'
  AND p.permission_key = 'customer_order.payment.review'
ON CONFLICT (role_id, permission_id) DO NOTHING;