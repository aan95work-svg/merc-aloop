
-- MercaLoop catalogue permissions
-- Super Admin receives all three permissions.
-- Other roles can be granted access separately.

INSERT INTO public.permissions (
  name,
  permission_key,
  description
)
VALUES
  (
    'View catalogue',
    'catalogue.view',
    'View catalogue categories, brands, products, variants and wholesale prices.'
  ),
  (
    'Manage catalogue',
    'catalogue.manage',
    'Create, edit and manage categories, brands, products and product variants.'
  ),
  (
    'Manage catalogue pricing',
    'catalogue.price.manage',
    'Create and manage country-specific wholesale product prices.'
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
  AND p.permission_key IN (
    'catalogue.view',
    'catalogue.manage',
    'catalogue.price.manage'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;
