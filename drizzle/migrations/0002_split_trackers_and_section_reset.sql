ALTER TABLE public.monthly_bills
  ADD COLUMN side text CHECK (side IN ('personal', 'business')),
  ADD COLUMN other_reason text;
ALTER TABLE public.extra_income
  ADD COLUMN side text CHECK (side IN ('personal', 'business'));
ALTER TABLE public.clients ADD COLUMN removed_at timestamptz;

COMMENT ON COLUMN public.monthly_bills.other_reason IS 'Typed text for the "Other" reason; NULL when Other is not chosen';
COMMENT ON COLUMN public.clients.removed_at IS 'Set when the client list was reset but invoices still need the client name';

-- Entries that arrive without a side get the one that matches how they were used before the split.
CREATE FUNCTION public.set_entry_side()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.side IS NULL THEN
    IF TG_TABLE_NAME = 'monthly_bills' THEN
      NEW.side := 'personal';
    ELSE
      NEW.side := CASE WHEN NEW.category = 'w2' OR (NEW.category <> 'business_expense' AND NEW.item_category = 'Investments') THEN 'personal' ELSE 'business' END;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_monthly_bills_side BEFORE INSERT OR UPDATE ON public.monthly_bills FOR EACH ROW EXECUTE FUNCTION public.set_entry_side();
CREATE TRIGGER trg_extra_income_side BEFORE INSERT OR UPDATE ON public.extra_income FOR EACH ROW EXECUTE FUNCTION public.set_entry_side();

UPDATE public.monthly_bills SET side = 'personal' WHERE side IS NULL;
UPDATE public.extra_income SET side = CASE WHEN category = 'w2' OR (category <> 'business_expense' AND item_category = 'Investments') THEN 'personal' ELSE 'business' END WHERE side IS NULL;

-- Clears one section for the signed-in user, all or nothing. Runs with the caller's own access rules.
CREATE FUNCTION public.reset_section(_section text, _tz text DEFAULT 'America/New_York')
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
        AND NOT EXISTS (SELECT 1 FROM public.invoices i WHERE i.client_id = c.id);
      UPDATE public.clients SET removed_at = now(), owner_name = NULL, phone = NULL, notes = NULL, scope_of_work = NULL,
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
REVOKE EXECUTE ON FUNCTION public.reset_section(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_section(text, text) TO authenticated;