-- ==============================================================================
-- PUNE YOGA STUDIO & CAFÉ PLATFORM
-- Migration: Simplify roles to owner, kitchen_staff, cafe_front_desk, reception,
-- member, trial_member and enforce strict owner-only management in RLS helpers.
-- ==============================================================================

-- Step 1: Add new enum values and commit them before referencing them
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'cafe_front_desk';
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'reception';
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'trial_member';
COMMIT;

-- Step 2: Migrate any legacy role assignments to the simplified role model
UPDATE public.user_roles SET role = 'owner' WHERE role IN ('admin', 'manager');
UPDATE public.user_roles SET role = 'reception' WHERE role IN ('front_desk', 'trainer');
UPDATE public.user_roles SET role = 'owner' WHERE role = 'inventory_staff';

-- Tighten RLS helper functions to strictly owner
CREATE OR REPLACE FUNCTION public.is_admin_or_owner(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = _user_id AND role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_management(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = _user_id AND role = 'owner'
  );
$$;
