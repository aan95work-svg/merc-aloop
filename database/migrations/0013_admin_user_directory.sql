
-- MercaLoop: secure Admin User Directory.
-- Migration 0013. Apply manually in Supabase SQL Editor.

INSERT INTO public.permissions (
  name,
  permission_key,
  description
)
VALUES (
  'View user directory',
  'user_directory.view',
  'View customer, reseller, and admin profile records in the Admin Dashboard.'
)
ON CONFLICT (permission_key) DO NOTHING;

-- Grant directory access to Super Admin only.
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
  AND p.permission_key = 'user_directory.view'
ON CONFLICT (role_id, permission_id) DO NOTHING;
