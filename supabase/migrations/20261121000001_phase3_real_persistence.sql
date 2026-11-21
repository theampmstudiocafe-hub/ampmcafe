-- ==============================================================================
-- PUNE YOGA STUDIO & CAFÉ PLATFORM
-- Migration: Phase 3 Real Postgres Persistence, Locked GST Counters,
--            32-Byte Crypto QR Tokens, RLS Hardening & Signup Trigger
-- ==============================================================================

-- 1. Extend enums to cover all Phase 3 KOT & Order lifecycle states
ALTER TYPE kot_status_enum ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE kot_status_enum ADD VALUE IF NOT EXISTS 'preparing';
ALTER TYPE kot_status_enum ADD VALUE IF NOT EXISTS 'rejected';

ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'payment_pending';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'paid';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'ready';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'payment_failed';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'expired';
ALTER TYPE order_status_enum ADD VALUE IF NOT EXISTS 'cash_verification_pending';

-- 2. Scoped guest order status token (32-byte random) & invoice number on orders
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS order_status_token TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS invoice_number TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_orders_status_token ON orders(order_status_token) WHERE order_status_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;

-- 3. Atomic daily KOT sequence RPC (fast non-gapless counter per station per day)
CREATE OR REPLACE FUNCTION public.get_next_kot_counter(
  p_op_date DATE,
  p_station kitchen_station_enum
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq INT;
BEGIN
  INSERT INTO daily_kot_counters (operational_date, station, last_seq)
  VALUES (p_op_date, p_station, 1)
  ON CONFLICT (operational_date, station)
  DO UPDATE SET last_seq = daily_kot_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN v_seq;
END;
$$;

-- 4. Locked gapless invoice & credit note counter table (strictly <= 16 chars per GST rule)
CREATE TABLE IF NOT EXISTS invoice_counters (
  series TEXT NOT NULL,
  fy TEXT NOT NULL,
  last_seq INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (series, fy),
  CHECK (char_length(series) <= 4),
  CHECK (char_length(fy) = 5)
);

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_series TEXT,
  p_fy TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq INT;
  v_doc TEXT;
BEGIN
  INSERT INTO invoice_counters (series, fy, last_seq)
  VALUES (p_series, p_fy, 0)
  ON CONFLICT (series, fy) DO NOTHING;

  SELECT last_seq + 1
    INTO v_seq
    FROM invoice_counters
   WHERE series = p_series AND fy = p_fy
     FOR UPDATE;

  UPDATE invoice_counters
     SET last_seq = v_seq, updated_at = NOW()
   WHERE series = p_series AND fy = p_fy;

  -- Format: <SERIES>/<FY>/<0001> (e.g. AM/26-27/0001 = 13 chars, P1/26-27/0001 = 13 chars, CN/26-27/0001 = 13 chars)
  v_doc := p_series || '/' || p_fy || '/' || lpad(v_seq::TEXT, 4, '0');

  IF char_length(v_doc) > 16 THEN
    RAISE EXCEPTION 'Generated GST document number "%" exceeds 16-character statutory limit', v_doc;
  END IF;

  RETURN v_doc;
END;
$$;

-- Enforce <= 16 char statutory constraint on invoices table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_number_max_16_chars'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_number_max_16_chars
      CHECK (char_length(invoice_number) <= 16);
  END IF;
END $$;

-- 5. Enable RLS on all Phase 3 operational tables (deny by default)
ALTER TABLE daily_kot_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE print_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_kot_counters_staff_access" ON daily_kot_counters;
CREATE POLICY "daily_kot_counters_staff_access" ON daily_kot_counters
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'kitchen_staff')
    OR public.has_role(auth.uid(), 'front_desk')
    OR public.is_management(auth.uid())
  );

DROP POLICY IF EXISTS "print_jobs_staff_access" ON print_jobs;
CREATE POLICY "print_jobs_staff_access" ON print_jobs
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'kitchen_staff')
    OR public.has_role(auth.uid(), 'front_desk')
    OR public.is_management(auth.uid())
  );

DROP POLICY IF EXISTS "invoice_counters_management_access" ON invoice_counters;
CREATE POLICY "invoice_counters_management_access" ON invoice_counters
  FOR ALL TO authenticated
  USING (public.is_management(auth.uid()));

DROP POLICY IF EXISTS "orders_staff_write" ON orders;
CREATE POLICY "orders_staff_write" ON orders
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'kitchen_staff')
    OR public.has_role(auth.uid(), 'front_desk')
    OR public.is_management(auth.uid())
  );

DROP POLICY IF EXISTS "order_items_staff_access" ON order_items;
CREATE POLICY "order_items_staff_access" ON order_items
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'kitchen_staff')
    OR public.has_role(auth.uid(), 'front_desk')
    OR public.is_management(auth.uid())
  );

DROP POLICY IF EXISTS "dining_tables_staff_update" ON dining_tables;
CREATE POLICY "dining_tables_staff_update" ON dining_tables
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'front_desk')
    OR public.is_management(auth.uid())
  );

DROP POLICY IF EXISTS "menu_items_kitchen_update" ON menu_items;
CREATE POLICY "menu_items_kitchen_update" ON menu_items
  FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'kitchen_staff')
    OR public.is_management(auth.uid())
  );

-- 6. Rotate any legacy short QR table tokens (< 40 chars) to 32-byte cryptographic random hex
UPDATE dining_tables
   SET qr_code_token = encode(gen_random_bytes(32), 'hex')
 WHERE char_length(qr_code_token) < 40;

-- 7. Automatic profile & default 'member' role trigger for new Supabase Auth signups
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_display TEXT;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1), 'Member');
  v_display := split_part(v_full_name, ' ', 1) || '_' || substr(replace(NEW.id::TEXT, '-', ''), 1, 6);

  INSERT INTO public.profiles (id, full_name, display_name, email, phone, whatsapp_opt_in)
  VALUES (
    NEW.id,
    v_full_name,
    v_display,
    lower(NEW.email),
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE((NEW.raw_user_meta_data->>'whatsapp_opt_in')::BOOLEAN, FALSE)
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'member')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
