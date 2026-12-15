CREATE OR REPLACE FUNCTION public.get_portal_client(p_email text, p_owner uuid)
RETURNS TABLE(id uuid, company_name text, owner_name text, email text, contract_text text, contract_hidden boolean, contract_signed_name text, contract_signed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.company_name, c.owner_name, c.email, c.contract_text, c.contract_hidden, c.contract_signed_name, c.contract_signed_at
  FROM public.clients c
  WHERE lower(c.email) = lower(trim(p_email)) AND c.owner_user_id = p_owner
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_portal_client(text, uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read clients by email" ON public.clients;
DROP POLICY IF EXISTS "Anyone can read daily_notes" ON public.daily_notes;
DROP POLICY IF EXISTS "Anyone can read monthly_bills" ON public.monthly_bills;
DROP POLICY IF EXISTS "Anyone can read tax_reminders" ON public.tax_reminders;
DROP POLICY IF EXISTS "Anyone can read extra_income" ON public.extra_income;
DROP POLICY IF EXISTS "Anyone can read goals" ON public.goals;