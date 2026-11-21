-- ==============================================================================
-- PUNE YOGA STUDIO & CAFÉ PLATFORM
-- Migration 07: Studio Admin Real Postgres RLS & Feedback Resolution Columns
-- ==============================================================================
-- Idempotent migration enabling direct user-scoped RLS writes for studio admin
-- workflows (Bookings roster/check-in/walk-in/override, Feedback resolution,
-- Packs & Credit Adjustments, Audit Logs) on ap-south-1 / production Supabase.
-- ==============================================================================

-- 1. Feedback resolution metadata columns
ALTER TABLE feedback
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
  ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

-- 2. Bookings check-in audit columns
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS checked_in_by UUID REFERENCES profiles(id) ON DELETE SET NULL;

-- 3. RLS policies for feedback management updates
DROP POLICY IF EXISTS "feedback_management_update" ON feedback;
CREATE POLICY "feedback_management_update" ON feedback
  FOR UPDATE TO authenticated
  USING (public.is_management(auth.uid()))
  WITH CHECK (public.is_management(auth.uid()));

DROP POLICY IF EXISTS "feedback_management_insert" ON feedback;
CREATE POLICY "feedback_management_insert" ON feedback
  FOR INSERT TO authenticated
  WITH CHECK (public.is_management(auth.uid()));

-- 4. RLS policies for audit_logs (management read, authenticated staff insert own actor_id)
DROP POLICY IF EXISTS "audit_logs_management_read" ON audit_logs;
CREATE POLICY "audit_logs_management_read" ON audit_logs
  FOR SELECT TO authenticated
  USING (public.is_management(auth.uid()));

DROP POLICY IF EXISTS "audit_logs_staff_insert" ON audit_logs;
CREATE POLICY "audit_logs_staff_insert" ON audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND (
      public.is_management(auth.uid())
      OR public.has_role(auth.uid(), 'front_desk')
      OR public.has_role(auth.uid(), 'trainer')
    )
  );

-- 5. RLS policies allowing managers to adjust user_packs and credit_ledger
DROP POLICY IF EXISTS "user_packs_management_all" ON user_packs;
CREATE POLICY "user_packs_management_all" ON user_packs
  FOR ALL TO authenticated
  USING (public.is_management(auth.uid()))
  WITH CHECK (public.is_management(auth.uid()));

DROP POLICY IF EXISTS "credit_ledger_management_all" ON credit_ledger;
CREATE POLICY "credit_ledger_management_all" ON credit_ledger
  FOR ALL TO authenticated
  USING (public.is_management(auth.uid()))
  WITH CHECK (public.is_management(auth.uid()));

-- 6. RLS policy allowing trainers to check in attendees of their own sessions
DROP POLICY IF EXISTS "bookings_trainer_update_own_sessions" ON bookings;
CREATE POLICY "bookings_trainer_update_own_sessions" ON bookings
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM class_sessions cs
      JOIN trainers t ON cs.trainer_id = t.id
      WHERE cs.id = bookings.session_id AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM class_sessions cs
      JOIN trainers t ON cs.trainer_id = t.id
      WHERE cs.id = bookings.session_id AND t.user_id = auth.uid()
    )
  );
