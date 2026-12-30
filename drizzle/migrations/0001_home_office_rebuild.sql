
-- Business profile details shown on invoices
ALTER TABLE public.profiles
  ADD COLUMN business_email text,
  ADD COLUMN business_phone text,
  ADD COLUMN business_address text,
  ADD COLUMN logo_url text,
  ADD COLUMN monthly_income_goal numeric(12,2);

-- Clients: email is unique per owner, not across every account
ALTER TABLE public.clients
  ADD COLUMN phone text,
  ADD COLUMN address text,
  ADD COLUMN notes text;
ALTER TABLE public.clients DROP CONSTRAINT clients_email_key;
CREATE UNIQUE INDEX clients_owner_email_key ON public.clients (owner_user_id, lower(email));

-- Invoices
ALTER TABLE public.invoices
  ADD COLUMN invoice_number text,
  ADD COLUMN line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN discount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN issue_date date,
  ADD COLUMN share_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN tax_excluded boolean NOT NULL DEFAULT false;

UPDATE public.invoices i SET
  issue_date = (i.created_at AT TIME ZONE 'America/New_York')::date,
  invoice_number = 'INV-' || lpad(n.rn::text, 4, '0')
FROM (SELECT id, row_number() OVER (PARTITION BY owner_user_id ORDER BY created_at, id) rn FROM public.invoices) n
WHERE n.id = i.id;

ALTER TABLE public.invoices ALTER COLUMN issue_date SET DEFAULT CURRENT_DATE;
CREATE UNIQUE INDEX invoices_owner_number_key ON public.invoices (owner_user_id, invoice_number);
CREATE UNIQUE INDEX invoices_share_token_key ON public.invoices (share_token);
CREATE INDEX idx_invoices_client ON public.invoices (client_id);

CREATE OR REPLACE FUNCTION public.prepare_invoice()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _subtotal numeric := 0;
  _taxable numeric;
  _next integer;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.client_id IS DISTINCT FROM OLD.client_id OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
    IF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.owner_user_id IS NOT DISTINCT FROM NEW.owner_user_id) THEN
      RAISE EXCEPTION 'Choose one of your own clients for this invoice';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.invoice_number IS NULL THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('invoice_number:' || COALESCE(NEW.owner_user_id::text, ''), 0));
      SELECT COALESCE(max(substring(invoice_number from '([0-9]{1,8})$')::integer), 0) + 1 INTO _next
        FROM public.invoices WHERE owner_user_id = NEW.owner_user_id;
      NEW.invoice_number := 'INV-' || lpad(_next::text, 4, '0');
    END IF;
    IF NEW.status = 'paid' AND NEW.paid_at IS NULL THEN NEW.paid_at := now(); END IF;
  ELSIF NEW.invoice_number IS NULL THEN
    NEW.invoice_number := OLD.invoice_number;
  END IF;

  -- Itemised invoices: the total always comes from the line items.
  IF jsonb_typeof(NEW.line_items) = 'array' AND jsonb_array_length(NEW.line_items) > 0 THEN
    SELECT COALESCE(sum(round((e->>'quantity')::numeric * (e->>'unit_price')::numeric, 2)), 0) INTO _subtotal
      FROM jsonb_array_elements(NEW.line_items) e;
    NEW.discount := LEAST(GREATEST(COALESCE(NEW.discount, 0), 0), GREATEST(_subtotal, 0));
    NEW.tax_rate := GREATEST(COALESCE(NEW.tax_rate, 0), 0);
    _taxable := _subtotal - NEW.discount;
    NEW.price := _taxable + round(_taxable * NEW.tax_rate / 100, 2);

    IF NEW.payment_plan = 'monthly' THEN
      IF NEW.plan_start_date IS NULL THEN RAISE EXCEPTION 'Monthly billing needs a start date'; END IF;
      NEW.plan_monthly_amount := NEW.price;
      NEW.plan_months := CASE WHEN NEW.plan_end_date IS NULL THEN NULL ELSE GREATEST(1,
        ((extract(year FROM NEW.plan_end_date) - extract(year FROM NEW.plan_start_date)) * 12
        + extract(month FROM NEW.plan_end_date) - extract(month FROM NEW.plan_start_date) + 1)::integer) END;
    ELSE
      NEW.plan_start_date := NULL; NEW.plan_end_date := NULL;
      NEW.plan_months := NULL; NEW.plan_monthly_amount := NULL;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_invoices_prepare BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.prepare_invoice();

-- Notes
ALTER TABLE public.daily_notes
  ADD COLUMN title text,
  ADD COLUMN pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.daily_notes SET updated_at = created_at;
CREATE TRIGGER trg_daily_notes_updated BEFORE UPDATE OF title, content ON public.daily_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_daily_notes_owner_recent ON public.daily_notes (owner_user_id, pinned DESC, updated_at DESC);

-- Bill tracker
ALTER TABLE public.monthly_bills
  ADD COLUMN category text NOT NULL DEFAULT 'Other',
  ADD COLUMN due_date date,
  ADD COLUMN recurring boolean NOT NULL DEFAULT true,
  ADD COLUMN ends_on date;
ALTER TABLE public.extra_income
  ADD COLUMN item_category text NOT NULL DEFAULT 'Other',
  ADD COLUMN due_date date,
  ADD COLUMN recurring boolean NOT NULL DEFAULT true,
  ADD COLUMN ends_on date,
  ADD COLUMN hidden boolean NOT NULL DEFAULT false;
UPDATE public.extra_income SET item_category = 'Salary' WHERE category = 'w2';

CREATE TABLE public.entry_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  bill_id uuid REFERENCES public.monthly_bills(id) ON DELETE CASCADE,
  income_id uuid REFERENCES public.extra_income(id) ON DELETE CASCADE,
  month date NOT NULL,
  amount numeric(12,2) NOT NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entry_payments_one_parent CHECK ((bill_id IS NULL) <> (income_id IS NULL)),
  CONSTRAINT entry_payments_bill_month UNIQUE (bill_id, month),
  CONSTRAINT entry_payments_income_month UNIQUE (income_id, month)
);
CREATE INDEX idx_entry_payments_owner_month ON public.entry_payments (owner_user_id, month);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entry_payments TO authenticated;
GRANT ALL ON public.entry_payments TO service_role;
ALTER TABLE public.entry_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own entry payments" ON public.entry_payments FOR SELECT TO authenticated
  USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners add own entry payments" ON public.entry_payments FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (select auth.uid())
    AND (bill_id IS NULL OR bill_id IN (SELECT id FROM public.monthly_bills WHERE owner_user_id = (select auth.uid())))
    AND (income_id IS NULL OR income_id IN (SELECT id FROM public.extra_income WHERE owner_user_id = (select auth.uid()))));
CREATE POLICY "Owners update own entry payments" ON public.entry_payments FOR UPDATE TO authenticated
  USING (owner_user_id = (select auth.uid()))
  WITH CHECK (owner_user_id = (select auth.uid())
    AND (bill_id IS NULL OR bill_id IN (SELECT id FROM public.monthly_bills WHERE owner_user_id = (select auth.uid())))
    AND (income_id IS NULL OR income_id IN (SELECT id FROM public.extra_income WHERE owner_user_id = (select auth.uid()))));
CREATE POLICY "Owners delete own entry payments" ON public.entry_payments FOR DELETE TO authenticated
  USING (owner_user_id = (select auth.uid()));

-- Daily planner
CREATE TABLE public.planner_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  title text NOT NULL,
  task_date date NOT NULL,
  task_time time,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_planner_tasks_owner_date ON public.planner_tasks (owner_user_id, task_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planner_tasks TO authenticated;
GRANT ALL ON public.planner_tasks TO service_role;
ALTER TABLE public.planner_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own tasks" ON public.planner_tasks FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners add own tasks" ON public.planner_tasks FOR INSERT TO authenticated WITH CHECK (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners update own tasks" ON public.planner_tasks FOR UPDATE TO authenticated USING (owner_user_id = (select auth.uid())) WITH CHECK (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners delete own tasks" ON public.planner_tasks FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE TRIGGER trg_planner_tasks_updated BEFORE UPDATE ON public.planner_tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Stripe income import: its upsert needs a plain unique index, the partial one rejected every row
CREATE UNIQUE INDEX tax_income_entries_owner_charge_key ON public.tax_income_entries (owner_user_id, stripe_charge_id);

-- Invoices are no longer readable without signing in
DROP POLICY IF EXISTS "Anyone can read visible approved/sent/paid invoices" ON public.invoices;

CREATE OR REPLACE FUNCTION public.invoice_business(_owner uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'name', COALESCE(NULLIF(trim(p.business_name), ''), p.full_name, 'Business'),
    'email', p.business_email, 'phone', p.business_phone, 'address', p.business_address, 'logo_url', p.logo_url,
    'zelle_handle', CASE WHEN 'zelle' = ANY(COALESCE(p.payment_methods, '{}')) THEN p.zelle_handle END,
    'cashapp_handle', CASE WHEN 'cashapp' = ANY(COALESCE(p.payment_methods, '{}')) THEN p.cashapp_handle END,
    'pays_in_portal', COALESCE(p.business_name ILIKE '%reed digital group%', false))
  FROM public.profiles p WHERE p.user_id = _owner;
$$;
REVOKE EXECUTE ON FUNCTION public.invoice_business(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_portal_invoices(p_email text, p_owner uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'business', public.invoice_business(c.owner_user_id),
    'client', jsonb_build_object('name', c.company_name, 'email', c.email, 'address', c.address),
    'invoices', COALESCE((
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (
        SELECT i.id, i.invoice_number, i.service, i.line_items, i.tax_rate, i.discount, i.price, i.issue_date, i.due_date,
          i.status, i.paid_at, i.created_at, i.message, i.deliverables, i.payment_method, i.deposit_required, i.deposit_amount,
          i.deposit_due_date, i.deposit_paid, i.payment_plan, i.plan_start_date, i.plan_end_date, i.plan_months, i.plan_monthly_amount
        FROM public.invoices i
        WHERE i.client_id = c.id AND i.owner_user_id = c.owner_user_id AND i.status <> 'draft'
          AND NOT i.deactivated AND NOT i.hidden_from_client) x), '[]'::jsonb))
  FROM public.clients c
  WHERE lower(c.email) = lower(trim(p_email)) AND c.owner_user_id = p_owner
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_portal_invoices(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_portal_invoices(text, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_shared_invoice(p_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'business', public.invoice_business(i.owner_user_id),
    'client', jsonb_build_object('name', c.company_name, 'email', c.email, 'address', c.address),
    'invoice', jsonb_build_object(
      'id', i.id, 'invoice_number', i.invoice_number, 'service', i.service, 'line_items', i.line_items, 'tax_rate', i.tax_rate,
      'discount', i.discount, 'price', i.price, 'issue_date', i.issue_date, 'due_date', i.due_date, 'status', i.status,
      'paid_at', i.paid_at, 'created_at', i.created_at, 'message', i.message, 'payment_method', i.payment_method,
      'deposit_required', i.deposit_required, 'deposit_amount', i.deposit_amount, 'deposit_due_date', i.deposit_due_date,
      'deposit_paid', i.deposit_paid, 'payment_plan', i.payment_plan, 'plan_start_date', i.plan_start_date,
      'plan_end_date', i.plan_end_date, 'plan_months', i.plan_months, 'plan_monthly_amount', i.plan_monthly_amount))
  FROM public.invoices i JOIN public.clients c ON c.id = i.client_id
  WHERE i.share_token = p_token AND i.status <> 'draft' AND NOT i.deactivated AND NOT i.hidden_from_client;
$$;
REVOKE EXECUTE ON FUNCTION public.get_shared_invoice(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_invoice(uuid) TO anon, authenticated, service_role;

-- Keeps tax income in step with paid invoices, without duplicates or deleted rows coming back
CREATE OR REPLACE FUNCTION public.sync_invoice_income(_tz text DEFAULT 'America/New_York')
RETURNS void LANGUAGE sql SET search_path = public AS $$
  DELETE FROM public.tax_income_entries t USING public.invoices i
    WHERE t.invoice_id = i.id AND t.owner_user_id = auth.uid() AND i.owner_user_id = auth.uid()
      AND (i.status <> 'paid' OR i.tax_excluded);
  INSERT INTO public.tax_income_entries (owner_user_id, entry_date, date_precision, source, amount, invoice_id)
    SELECT i.owner_user_id, COALESCE((i.paid_at AT TIME ZONE _tz)::date, i.due_date), 'day', 'Invoice: ' || i.service, i.price, i.id
    FROM public.invoices i
    WHERE i.owner_user_id = auth.uid() AND i.status = 'paid' AND NOT i.tax_excluded
    ON CONFLICT (invoice_id) DO NOTHING;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_invoice_income(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_invoice_income(text) TO authenticated;

-- Names of the people on the other side of an accountant link
CREATE OR REPLACE FUNCTION public.linked_profile_names()
RETURNS TABLE(user_id uuid, full_name text, business_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.full_name, p.business_name FROM public.profiles p
  WHERE p.user_id IN (
    SELECT client_user_id FROM public.accountant_clients WHERE accountant_user_id = auth.uid()
    UNION SELECT accountant_user_id FROM public.accountant_clients WHERE client_user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.linked_profile_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.linked_profile_names() TO authenticated;
