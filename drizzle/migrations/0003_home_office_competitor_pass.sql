-- ── Invoices: part payments, repeats, reminders ─────────────────────────
ALTER TABLE public.invoices
  ADD COLUMN amount_paid numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN repeat_monthly boolean NOT NULL DEFAULT false,
  ADD COLUMN repeat_day smallint,
  ADD COLUMN last_reminder_at timestamptz;
COMMENT ON COLUMN public.invoices.amount_paid IS 'Sum of invoice_payments, kept by trigger. Does not include the deposit.';
COMMENT ON COLUMN public.invoices.repeat_monthly IS 'Only the newest invoice of a repeating series carries this.';

CREATE TABLE public.invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  paid_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_invoice_payments_invoice ON public.invoice_payments (invoice_id);
CREATE INDEX idx_invoice_payments_owner ON public.invoice_payments (owner_user_id);
GRANT SELECT, INSERT, DELETE ON public.invoice_payments TO authenticated;
GRANT ALL ON public.invoice_payments TO service_role;
ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own invoice payments" ON public.invoice_payments FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners add own invoice payments" ON public.invoice_payments FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (select auth.uid()) AND invoice_id IN (SELECT id FROM public.invoices WHERE owner_user_id = (select auth.uid())));
CREATE POLICY "Owners delete own invoice payments" ON public.invoice_payments FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));

CREATE FUNCTION public.sum_invoice_payments()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  _inv public.invoices;
BEGIN
  SELECT * INTO _inv FROM public.invoices WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE public.invoices SET amount_paid = COALESCE((SELECT sum(amount) FROM public.invoice_payments WHERE invoice_id = _id), 0)
    WHERE id = _id RETURNING * INTO _inv;
  IF TG_OP = 'INSERT' AND _inv.amount_paid > (_inv.price - (CASE WHEN _inv.deposit_required AND _inv.deposit_paid THEN COALESCE(_inv.deposit_amount, 0) ELSE 0 END)) THEN
    RAISE EXCEPTION 'That is more than they still owe.';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_invoice_payments_sum AFTER INSERT OR DELETE ON public.invoice_payments FOR EACH ROW EXECUTE FUNCTION public.sum_invoice_payments();

-- Makes the next invoice of each repeating one, not sent, when its month comes round.
CREATE FUNCTION public.make_repeat_invoices(_today date)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _made integer := 0;
  _round integer := 0;
  _inv record;
  _new uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF _today > current_date + 1 THEN RAISE EXCEPTION 'Not a valid day'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('repeat_invoices:' || _me::text, 0));
  LOOP
    _round := _round + 1;
    EXIT WHEN _round > 12;
    SELECT i.*, x.next_on INTO _inv FROM public.invoices i
      JOIN public.clients c ON c.id = i.client_id AND c.removed_at IS NULL
      CROSS JOIN LATERAL (SELECT date_trunc('month', i.issue_date)::date AS first) f
      CROSS JOIN LATERAL (SELECT (f.first + interval '1 month')::date + LEAST(COALESCE(i.repeat_day, extract(day FROM i.issue_date)::int),
        extract(day FROM (f.first + interval '2 months' - interval '1 day'))::int) - 1 AS next_on) x
      WHERE i.owner_user_id = _me AND i.repeat_monthly AND NOT i.deactivated AND i.issue_date IS NOT NULL AND x.next_on <= _today
      ORDER BY x.next_on, i.id LIMIT 1;
    EXIT WHEN NOT FOUND;
    UPDATE public.invoices SET repeat_monthly = false WHERE id = _inv.id;
    INSERT INTO public.invoices (owner_user_id, client_id, service, price, line_items, discount, tax_rate, message, payment_method, status, issue_date, due_date, repeat_monthly, repeat_day)
      VALUES (_me, _inv.client_id, _inv.service, _inv.price, _inv.line_items, _inv.discount, _inv.tax_rate, _inv.message, _inv.payment_method, 'draft',
        _inv.next_on, _inv.next_on + GREATEST(_inv.due_date - _inv.issue_date, 0), true, COALESCE(_inv.repeat_day, extract(day FROM _inv.issue_date)::int))
      RETURNING id INTO _new;
    INSERT INTO public.system_notifications (user_id, kind, title, body, cta_url)
      VALUES (_me, 'repeat_invoice', 'A monthly invoice is ready to send', _inv.service, '/home-office/invoices/' || _new);
    _made := _made + 1;
  END LOOP;
  RETURN _made;
END $$;
REVOKE EXECUTE ON FUNCTION public.make_repeat_invoices(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.make_repeat_invoices(date) TO authenticated;

-- ── Estimates ───────────────────────────────────────────────────────────
CREATE TABLE public.estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  estimate_number text,
  service text NOT NULL,
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  price numeric(12,2) NOT NULL DEFAULT 0,
  issue_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/New_York')::date),
  valid_until date NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'declined')),
  responded_at timestamptz,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  share_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_user_id, estimate_number)
);
CREATE INDEX idx_estimates_client ON public.estimates (client_id);
CREATE INDEX idx_estimates_invoice ON public.estimates (invoice_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimates TO authenticated;
GRANT ALL ON public.estimates TO service_role;
ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own estimates" ON public.estimates FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners add own estimates" ON public.estimates FOR INSERT TO authenticated WITH CHECK (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners update own estimates" ON public.estimates FOR UPDATE TO authenticated USING (owner_user_id = (select auth.uid())) WITH CHECK (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners delete own estimates" ON public.estimates FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));

CREATE FUNCTION public.prepare_estimate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _subtotal numeric;
  _next integer;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.client_id IS DISTINCT FROM OLD.client_id OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
    IF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.owner_user_id = NEW.owner_user_id) THEN
      RAISE EXCEPTION 'Choose one of your own clients for this estimate';
    END IF;
  END IF;
  IF NEW.estimate_number IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('estimate_number:' || NEW.owner_user_id::text, 0));
    SELECT COALESCE(max(substring(estimate_number from '([0-9]{1,8})$')::integer), 0) + 1 INTO _next FROM public.estimates WHERE owner_user_id = NEW.owner_user_id;
    NEW.estimate_number := 'EST-' || lpad(_next::text, 4, '0');
  END IF;
  SELECT COALESCE(sum(round((e->>'quantity')::numeric * (e->>'unit_price')::numeric, 2)), 0) INTO _subtotal FROM jsonb_array_elements(NEW.line_items) e;
  NEW.discount := LEAST(GREATEST(COALESCE(NEW.discount, 0), 0), GREATEST(_subtotal, 0));
  NEW.tax_rate := GREATEST(COALESCE(NEW.tax_rate, 0), 0);
  NEW.price := _subtotal - NEW.discount + round((_subtotal - NEW.discount) * NEW.tax_rate / 100, 2);
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_estimates_prepare BEFORE INSERT OR UPDATE ON public.estimates FOR EACH ROW EXECUTE FUNCTION public.prepare_estimate();

-- One press turns an estimate into an invoice; a second press gives back the same invoice.
CREATE FUNCTION public.estimate_to_invoice(_id uuid, _today date, _methods text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _e public.estimates;
  _new uuid;
BEGIN
  SELECT * INTO _e FROM public.estimates WHERE id = _id AND owner_user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Estimate not found'; END IF;
  IF _e.invoice_id IS NOT NULL THEN RETURN _e.invoice_id; END IF;
  INSERT INTO public.invoices (owner_user_id, client_id, service, price, line_items, discount, tax_rate, message, payment_method, status, issue_date, due_date)
    VALUES (_e.owner_user_id, _e.client_id, _e.service, _e.price, _e.line_items, _e.discount, _e.tax_rate, _e.message, _methods, 'draft', _today, _today + 14)
    RETURNING id INTO _new;
  UPDATE public.estimates SET invoice_id = _new, status = 'accepted', responded_at = COALESCE(responded_at, now()) WHERE id = _id;
  RETURN _new;
END $$;
REVOKE EXECUTE ON FUNCTION public.estimate_to_invoice(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estimate_to_invoice(uuid, date, text) TO authenticated;

-- ── The client's own private page ───────────────────────────────────────
ALTER TABLE public.clients ADD COLUMN portal_token uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX clients_portal_token_key ON public.clients (portal_token);

CREATE TABLE public.client_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  author text NOT NULL CHECK (author IN ('owner', 'client')),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (length(btrim(question)) BETWEEN 1 AND 500),
  answer text CHECK (length(answer) <= 4000),
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 255),
  path text NOT NULL UNIQUE,
  size_bytes bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- The download link is made by the server, so a record may only ever point into its owner's own folder.
  CONSTRAINT client_files_own_folder CHECK (path LIKE owner_user_id::text || '/clients/%' AND path NOT LIKE '%..%')
);
CREATE INDEX idx_client_messages_client ON public.client_messages (client_id, created_at);
CREATE INDEX idx_client_messages_owner ON public.client_messages (owner_user_id, read_at);
CREATE INDEX idx_client_questions_client ON public.client_questions (client_id);
CREATE INDEX idx_client_questions_owner ON public.client_questions (owner_user_id);
CREATE INDEX idx_client_files_client ON public.client_files (client_id);
CREATE INDEX idx_client_files_owner ON public.client_files (owner_user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_messages, public.client_questions, public.client_files TO authenticated;
GRANT ALL ON public.client_messages, public.client_questions, public.client_files TO service_role;
ALTER TABLE public.client_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own client messages" ON public.client_messages FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners write to own clients" ON public.client_messages FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (select auth.uid()) AND author = 'owner' AND client_id IN (SELECT id FROM public.clients WHERE owner_user_id = (select auth.uid())));
CREATE POLICY "Owners delete own client messages" ON public.client_messages FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners mark own client messages read" ON public.client_messages FOR UPDATE TO authenticated USING (owner_user_id = (select auth.uid()))
  WITH CHECK (owner_user_id = (select auth.uid()) AND client_id IN (SELECT id FROM public.clients WHERE owner_user_id = (select auth.uid())));
REVOKE UPDATE ON public.client_messages FROM authenticated;
GRANT UPDATE (read_at) ON public.client_messages TO authenticated;
CREATE POLICY "Owners read own client questions" ON public.client_questions FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners ask own clients" ON public.client_questions FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (select auth.uid()) AND client_id IN (SELECT id FROM public.clients WHERE owner_user_id = (select auth.uid())));
CREATE POLICY "Owners delete own client questions" ON public.client_questions FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));
REVOKE UPDATE ON public.client_questions, public.client_files FROM authenticated;
CREATE POLICY "Owners read own client files" ON public.client_files FOR SELECT TO authenticated USING (owner_user_id = (select auth.uid()));
CREATE POLICY "Owners add own client files" ON public.client_files FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (select auth.uid()) AND client_id IN (SELECT id FROM public.clients WHERE owner_user_id = (select auth.uid())));
CREATE POLICY "Owners delete own client files" ON public.client_files FOR DELETE TO authenticated USING (owner_user_id = (select auth.uid()));

-- Earlier client comments carry on in the message thread.
INSERT INTO public.client_messages (owner_user_id, client_id, author, body, created_at, read_at)
SELECT c.owner_user_id, c.id, CASE WHEN m->>'author' = 'client' THEN 'client' ELSE 'owner' END, left(btrim(m->>'message'), 4000),
  COALESCE((m->>'created_at')::timestamptz, now()), now()
FROM public.clients c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.sow_comments) = 'array' THEN c.sow_comments ELSE '[]'::jsonb END) m
WHERE c.owner_user_id IS NOT NULL AND length(btrim(COALESCE(m->>'message', ''))) > 0;
COMMENT ON COLUMN public.clients.sow_comments IS 'DEPRECATED: replaced by client_messages';

-- Tells the owner something happened; a second one of the same kind freshens the first until it is read.
CREATE FUNCTION public.tell_owner(_owner uuid, _kind text, _title text, _body text, _url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.system_notifications SET title = _title, body = _body, created_at = now()
    WHERE user_id = _owner AND kind = _kind AND cta_url = _url AND read_at IS NULL AND dismissed_at IS NULL;
  IF NOT FOUND THEN
    INSERT INTO public.system_notifications (user_id, kind, title, body, cta_url) VALUES (_owner, _kind, _title, _body, _url);
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.tell_owner(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.get_client_page(p_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'business', public.invoice_business(c.owner_user_id),
    'client', jsonb_build_object('name', c.company_name, 'person', c.owner_name),
    'project', c.project_type, 'phases', c.phases,
    'contract', CASE WHEN NOT c.contract_hidden AND length(btrim(COALESCE(c.contract_text, ''))) > 0
      THEN jsonb_build_object('text', c.contract_text, 'signed_name', c.contract_signed_name, 'signed_at', c.contract_signed_at) END,
    'invoices', COALESCE((SELECT jsonb_agg(jsonb_build_object('invoice_number', i.invoice_number, 'service', i.service, 'price', i.price, 'status', i.status,
        'due_date', i.due_date, 'paid_at', i.paid_at, 'payment_plan', i.payment_plan, 'plan_monthly_amount', i.plan_monthly_amount,
        'deposit_required', i.deposit_required, 'deposit_amount', i.deposit_amount, 'deposit_paid', i.deposit_paid, 'amount_paid', i.amount_paid,
        'share_token', i.share_token) ORDER BY i.created_at DESC)
      FROM public.invoices i WHERE i.client_id = c.id AND i.owner_user_id = c.owner_user_id AND i.status <> 'draft' AND NOT i.deactivated AND NOT i.hidden_from_client), '[]'::jsonb),
    'estimates', COALESCE((SELECT jsonb_agg(jsonb_build_object('estimate_number', e.estimate_number, 'service', e.service, 'price', e.price, 'status', e.status,
        'valid_until', e.valid_until, 'share_token', e.share_token) ORDER BY e.created_at DESC)
      FROM public.estimates e WHERE e.client_id = c.id AND e.owner_user_id = c.owner_user_id AND e.status <> 'draft' AND e.invoice_id IS NULL), '[]'::jsonb),
    'messages', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body, 'created_at', m.created_at) ORDER BY m.created_at, m.id)
      FROM (SELECT * FROM public.client_messages WHERE client_id = c.id ORDER BY created_at DESC LIMIT 200) m), '[]'::jsonb),
    'questions', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'answer', q.answer) ORDER BY q.created_at, q.id)
      FROM public.client_questions q WHERE q.client_id = c.id), '[]'::jsonb),
    'files', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'created_at', f.created_at) ORDER BY f.created_at DESC)
      FROM public.client_files f WHERE f.client_id = c.id), '[]'::jsonb))
  FROM public.clients c WHERE c.portal_token = p_token AND c.removed_at IS NULL AND c.owner_user_id IS NOT NULL;
$$;

CREATE FUNCTION public.client_page_message(p_token uuid, p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c public.clients;
BEGIN
  SELECT * INTO _c FROM public.clients WHERE portal_token = p_token AND removed_at IS NULL AND owner_user_id IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'This page is no longer available.'; END IF;
  IF length(btrim(COALESCE(p_body, ''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Please type a message first.'; END IF;
  INSERT INTO public.client_messages (owner_user_id, client_id, author, body) VALUES (_c.owner_user_id, _c.id, 'client', btrim(p_body));
  PERFORM public.tell_owner(_c.owner_user_id, 'client_message', _c.company_name || ' wrote to you', left(btrim(p_body), 140), '/home-office/clients/' || _c.id || '?tab=messages');
END $$;

CREATE FUNCTION public.client_page_answer(p_token uuid, p_question uuid, p_answer text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c public.clients;
BEGIN
  SELECT * INTO _c FROM public.clients WHERE portal_token = p_token AND removed_at IS NULL AND owner_user_id IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'This page is no longer available.'; END IF;
  IF length(btrim(COALESCE(p_answer, ''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Please type your answer first.'; END IF;
  UPDATE public.client_questions SET answer = btrim(p_answer), answered_at = now() WHERE id = p_question AND client_id = _c.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'That question is no longer there.'; END IF;
  PERFORM public.tell_owner(_c.owner_user_id, 'client_answer', _c.company_name || ' answered your questions', NULL, '/home-office/clients/' || _c.id || '?tab=messages');
END $$;

CREATE FUNCTION public.client_page_sign(p_token uuid, p_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c public.clients;
BEGIN
  SELECT * INTO _c FROM public.clients WHERE portal_token = p_token AND removed_at IS NULL AND owner_user_id IS NOT NULL FOR UPDATE;
  IF NOT FOUND OR _c.contract_hidden OR length(btrim(COALESCE(_c.contract_text, ''))) = 0 THEN RAISE EXCEPTION 'There is no contract to sign.'; END IF;
  IF _c.contract_signed_at IS NOT NULL THEN RAISE EXCEPTION 'This contract is already signed.'; END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Please type your full name.'; END IF;
  UPDATE public.clients SET contract_signed_name = btrim(p_name), contract_signed_at = now() WHERE id = _c.id;
  PERFORM public.tell_owner(_c.owner_user_id, 'contract_signed', _c.company_name || ' signed the contract', NULL, '/home-office/clients/' || _c.id || '?tab=contract');
END $$;

CREATE FUNCTION public.get_shared_estimate(p_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'business', public.invoice_business(e.owner_user_id),
    'client', jsonb_build_object('name', c.company_name, 'email', c.email, 'address', c.address),
    'estimate', jsonb_build_object('id', e.id, 'estimate_number', e.estimate_number, 'service', e.service, 'line_items', e.line_items, 'discount', e.discount,
      'tax_rate', e.tax_rate, 'price', e.price, 'issue_date', e.issue_date, 'valid_until', e.valid_until, 'message', e.message, 'status', e.status, 'responded_at', e.responded_at))
  FROM public.estimates e JOIN public.clients c ON c.id = e.client_id
  WHERE e.share_token = p_token AND e.status <> 'draft';
$$;

CREATE FUNCTION public.answer_estimate(p_token uuid, p_accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _e public.estimates; _name text;
BEGIN
  SELECT * INTO _e FROM public.estimates WHERE share_token = p_token AND status <> 'draft' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This estimate is no longer available.'; END IF;
  IF _e.status <> 'sent' THEN RAISE EXCEPTION 'This estimate was already answered.'; END IF;
  IF p_accept AND _e.valid_until < (now() AT TIME ZONE 'America/New_York')::date THEN RAISE EXCEPTION 'This price has run out. Please ask for a new one.'; END IF;
  UPDATE public.estimates SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, responded_at = now() WHERE id = _e.id;
  SELECT company_name INTO _name FROM public.clients WHERE id = _e.client_id;
  PERFORM public.tell_owner(_e.owner_user_id, 'estimate_answer', _name || CASE WHEN p_accept THEN ' said yes to your price' ELSE ' said no to your price' END, _e.service, '/home-office/estimates/' || _e.id);
END $$;

REVOKE EXECUTE ON FUNCTION public.get_client_page(uuid), public.client_page_message(uuid, text), public.client_page_answer(uuid, uuid, text),
  public.client_page_sign(uuid, text), public.get_shared_estimate(uuid), public.answer_estimate(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_client_page(uuid), public.client_page_message(uuid, text), public.client_page_answer(uuid, uuid, text),
  public.client_page_sign(uuid, text), public.get_shared_estimate(uuid), public.answer_estimate(uuid, boolean) TO anon, authenticated, service_role;

-- ── Bill trackers and taxes ─────────────────────────────────────────────
ALTER TABLE public.monthly_bills ADD COLUMN receipt_path text, ADD COLUMN receipt_name text;
ALTER TABLE public.extra_income ADD COLUMN receipt_path text, ADD COLUMN receipt_name text;
ALTER TABLE public.tax_expenses ADD COLUMN receipt_path text, ADD COLUMN receipt_name text, ADD COLUMN source_key text;
CREATE UNIQUE INDEX tax_expenses_owner_source_key ON public.tax_expenses (owner_user_id, source_key);
COMMENT ON COLUMN public.tax_expenses.source_key IS 'Tracker entry and month this was copied from, so it is copied once';

-- ── Planner: repeating tasks ────────────────────────────────────────────
ALTER TABLE public.planner_tasks
  ADD COLUMN repeat text CHECK (repeat IN ('day', 'week', 'month')),
  ADD COLUMN repeat_from date;
COMMENT ON COLUMN public.planner_tasks.repeat_from IS 'The day the repeat is counted from; moving one task to another day does not shift the rest';

CREATE FUNCTION public.repeat_task()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _after date;
  _next date;
  _n integer := 0;
BEGIN
  IF NEW.repeat IS NULL THEN NEW.repeat_from := NULL; RETURN NEW; END IF;
  NEW.repeat_from := COALESCE(NEW.repeat_from, NEW.task_date);
  IF TG_OP = 'UPDATE' AND NEW.completed AND NOT OLD.completed THEN
    _after := GREATEST(NEW.task_date, (now() AT TIME ZONE 'America/New_York')::date);
    _n := CASE NEW.repeat WHEN 'day' THEN _after - NEW.repeat_from WHEN 'week' THEN (_after - NEW.repeat_from) / 7
      ELSE ((extract(year FROM _after) - extract(year FROM NEW.repeat_from)) * 12 + extract(month FROM _after) - extract(month FROM NEW.repeat_from))::int END;
    _n := GREATEST(_n, 0);
    LOOP
      _next := (NEW.repeat_from + _n * CASE NEW.repeat WHEN 'day' THEN interval '1 day' WHEN 'week' THEN interval '7 days' ELSE interval '1 month' END)::date;
      EXIT WHEN _next > _after;
      _n := _n + 1;
    END LOOP;
    INSERT INTO public.planner_tasks (owner_user_id, title, task_date, task_time, repeat, repeat_from)
      VALUES (NEW.owner_user_id, NEW.title, _next, NEW.task_time, NEW.repeat, NEW.repeat_from);
    -- The next one carries the repeat, so ticking this again does not make another.
    NEW.repeat := NULL;
    NEW.repeat_from := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_planner_tasks_repeat BEFORE INSERT OR UPDATE ON public.planner_tasks FOR EACH ROW EXECUTE FUNCTION public.repeat_task();

-- ── Private files: each person only ever reaches their own folder ───────
CREATE POLICY "Owners read own home office files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'home-office-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners add own home office files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'home-office-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners delete own home office files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'home-office-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Existing functions, now covering the new data ───────────────────────
CREATE OR REPLACE FUNCTION public.get_portal_invoices(p_email text, p_owner uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'business', public.invoice_business(c.owner_user_id),
    'client', jsonb_build_object('name', c.company_name, 'email', c.email, 'address', c.address),
    'invoices', COALESCE((
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (
        SELECT i.id, i.invoice_number, i.service, i.line_items, i.tax_rate, i.discount, i.price, i.issue_date, i.due_date,
          i.status, i.paid_at, i.created_at, i.message, i.deliverables, i.payment_method, i.deposit_required, i.deposit_amount,
          i.deposit_due_date, i.deposit_paid, i.amount_paid, i.payment_plan, i.plan_start_date, i.plan_end_date, i.plan_months, i.plan_monthly_amount
        FROM public.invoices i
        WHERE i.client_id = c.id AND i.owner_user_id = c.owner_user_id AND i.status <> 'draft'
          AND NOT i.deactivated AND NOT i.hidden_from_client) x), '[]'::jsonb))
  FROM public.clients c
  WHERE lower(c.email) = lower(trim(p_email)) AND c.owner_user_id = p_owner
  LIMIT 1;
$$;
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
      'deposit_paid', i.deposit_paid, 'amount_paid', i.amount_paid, 'payment_plan', i.payment_plan, 'plan_start_date', i.plan_start_date,
      'plan_end_date', i.plan_end_date, 'plan_months', i.plan_months, 'plan_monthly_amount', i.plan_monthly_amount))
  FROM public.invoices i JOIN public.clients c ON c.id = i.client_id
  WHERE i.share_token = p_token AND i.status <> 'draft' AND NOT i.deactivated AND NOT i.hidden_from_client;
$$;
CREATE OR REPLACE FUNCTION public.reset_section(_section text, _tz text DEFAULT 'America/New_York')
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  CASE _section
    WHEN 'notes' THEN
      DELETE FROM public.daily_notes WHERE owner_user_id = _me;
    WHEN 'invoices' THEN
      -- Income already earned belongs to Taxes, so it is recorded there before the invoices go.
      PERFORM public.sync_invoice_income(_tz);
      DELETE FROM public.invoices WHERE owner_user_id = _me;
      DELETE FROM public.estimates WHERE owner_user_id = _me;
      DELETE FROM public.clients WHERE owner_user_id = _me AND removed_at IS NOT NULL;
    WHEN 'personal_bills', 'business_bills' THEN
      DELETE FROM public.monthly_bills WHERE owner_user_id = _me AND side = split_part(_section, '_', 1);
      DELETE FROM public.extra_income WHERE owner_user_id = _me AND side = split_part(_section, '_', 1);
    WHEN 'planner' THEN
      DELETE FROM public.planner_tasks WHERE owner_user_id = _me;
      DELETE FROM public.goals WHERE owner_user_id = _me;
    WHEN 'clients' THEN
      -- Deleting a client deletes their invoices, so clients with invoices keep only what the invoice shows.
      DELETE FROM public.clients c WHERE c.owner_user_id = _me
        AND NOT EXISTS (SELECT 1 FROM public.invoices i WHERE i.client_id = c.id)
        AND NOT EXISTS (SELECT 1 FROM public.estimates e WHERE e.client_id = c.id);
      DELETE FROM public.client_messages WHERE owner_user_id = _me;
      DELETE FROM public.client_questions WHERE owner_user_id = _me;
      DELETE FROM public.client_files WHERE owner_user_id = _me;
      UPDATE public.clients SET removed_at = now(), portal_token = gen_random_uuid(), owner_name = NULL, phone = NULL, notes = NULL, scope_of_work = NULL,
        phases = '[]'::jsonb, sow_comments = '[]'::jsonb, project_type = NULL, project_build_cost = NULL, project_maintenance_cost = NULL,
        project_estimated_total = NULL, maintenance_plan = NULL, contract_text = NULL, contract_hidden = true,
        contract_signed_name = NULL, contract_signed_at = NULL
        WHERE owner_user_id = _me AND removed_at IS NULL;
    WHEN 'taxes' THEN
      -- Paid invoices and card charges would otherwise be added straight back.
      UPDATE public.invoices SET tax_excluded = true WHERE owner_user_id = _me AND status = 'paid' AND NOT tax_excluded;
      UPDATE public.profiles SET stripe_income_choice = NULL, stripe_income_key = NULL, stripe_income_connected_at = NULL, stripe_income_last_synced_at = NULL WHERE user_id = _me;
      DELETE FROM public.tax_income_entries WHERE owner_user_id = _me;
      DELETE FROM public.tax_expenses WHERE owner_user_id = _me;
      DELETE FROM public.tax_mileage_entries WHERE owner_user_id = _me;
      DELETE FROM public.tax_reminders WHERE owner_user_id = _me;
      DELETE FROM public.tax_w2_entries WHERE owner_user_id = _me;
      DELETE FROM public.tax_w2_documents WHERE owner_user_id = _me;
    WHEN 'accounting' THEN
      DELETE FROM public.bank_transactions WHERE owner_user_id = _me;
      DELETE FROM public.plaid_items WHERE owner_user_id = _me;
      DELETE FROM public.month_closes WHERE owner_user_id = _me;
      DELETE FROM public.accountant_settings WHERE owner_user_id = _me;
    WHEN 'messages' THEN
      DELETE FROM public.system_notifications WHERE user_id = _me;
    ELSE
      RAISE EXCEPTION 'Unknown section';
  END CASE;
END $$;
