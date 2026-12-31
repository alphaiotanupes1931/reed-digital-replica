import { FormEvent, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Client, Estimate, Invoice, must, useAccount, useClients, useEstimates, useInvoices, useSave } from "@/hooks/use-home-office";
import { addDays, earlierItems, formatMoney, invoiceTotals, itemsOf, lineTotal, PAY_LABELS, processingFee, takesCards, todayISO } from "@/lib/home-office";
import { areaCls, Choice, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, More, PageHeader, Panel, Segmented, tickCls, useUnsavedGuard } from "@/components/home-office/ui";
import ClientDialog from "@/components/home-office/ClientDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type Kind = "invoice" | "estimate";
type Plan = "one_time" | "repeat" | "monthly";
interface Row { key: number; description: string; quantity: string; unit_price: string }
let rowKey = 0;
const newRow = (r?: Partial<Row>): Row => ({ key: ++rowKey, description: "", quantity: "1", unit_price: "", ...r });

const blank = (clientId: string, kind: Kind, methods: string[]) => ({
  client_id: clientId, service: "", issue_date: todayISO(), due_date: addDays(todayISO(), kind === "estimate" ? 30 : 14), rows: [newRow()],
  discount: "", tax_rate: "", message: "", methods, plan: "one_time" as Plan,
  plan_start: todayISO(), plan_end: "", deposit: false, deposit_amount: "", deposit_due: todayISO(),
});
type Form = ReturnType<typeof blank>;

const rowsOf = (i: Invoice | Estimate) => itemsOf(i).map((r) => newRow({ description: r.description, quantity: String(r.quantity), unit_price: String(r.unit_price) }));
const shared = (i: Invoice | Estimate) => ({
  service: i.service, rows: rowsOf(i), discount: Number(i.discount) ? String(i.discount) : "", tax_rate: Number(i.tax_rate) ? String(i.tax_rate) : "", message: i.message ?? "",
});
const fromInvoice = (i: Invoice, copy: boolean, allowed: string[]): Form => {
  const base = blank(i.client_id, "invoice", allowed);
  const methods = i.payment_method.split(",").map((m) => m.trim()).filter((m) => allowed.includes(m));
  return {
    ...base, ...shared(i), methods: methods.length ? methods : allowed.slice(0, 1),
    ...(copy ? {} : { issue_date: i.issue_date ?? i.created_at.slice(0, 10), due_date: i.due_date }),
    plan: i.payment_plan === "monthly" ? "monthly" : i.repeat_monthly && !copy ? "repeat" : "one_time",
    plan_start: i.plan_start_date ?? todayISO(), plan_end: i.plan_end_date ?? "",
    deposit: i.deposit_required, deposit_amount: i.deposit_amount != null ? String(i.deposit_amount) : "", deposit_due: i.deposit_due_date ?? todayISO(),
  };
};

/** One form for both: an estimate is an invoice without the paying part. */
export default function InvoiceEditorPage({ kind = "invoice" }: { kind?: Kind }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { profile } = useAccount();
  const invoices = useInvoices();
  const estimates = useEstimates();
  const clients = useClients();
  const failed = invoices.error ?? clients.error ?? estimates.error;
  if (failed) return <Panel><ErrorState error={failed} retry={() => { invoices.refetch(); clients.refetch(); estimates.refetch(); }} /></Panel>;
  if (!invoices.data || !clients.data || !estimates.data) return <Panel flush><ListSkeleton rows={6} /></Panel>;

  const cards = takesCards(profile?.business_name);
  const mine = profile?.payment_methods ?? [];
  const allowed = [...(cards ? ["stripe"] : []), ...(mine.includes("zelle") ? ["zelle"] : []), ...(mine.includes("cashapp") ? ["cashapp"] : []), "cash"];
  const list: (Invoice | Estimate)[] = kind === "estimate" ? estimates.data : invoices.data;
  const source = list.find((i) => i.id === (id ?? params.get("from")));
  const back = kind === "estimate" ? "/home-office/invoices?view=estimates" : "/home-office/invoices";
  if (id && !source) return <Panel><EmptyState title={kind === "estimate" ? "Estimate not found" : "Invoice not found"} body="It may have been deleted." action={<Button variant="ink" asChild><Link to={back}>Go back</Link></Button>} /></Panel>;
  const empty = () => blank(params.get("client") ?? (clients.data.length === 1 ? clients.data[0].id : ""), kind, cards ? ["stripe"] : allowed.length > 1 ? allowed.filter((m) => m !== "cash") : ["cash"]);
  const start = !source ? empty() : kind === "invoice" ? fromInvoice(source as Invoice, !id, allowed)
    : { ...blank(source.client_id, kind, []), ...shared(source), ...(id ? { issue_date: (source as Estimate).issue_date, due_date: (source as Estimate).valid_until } : {}) };
  return <Editor key={id ?? "new"} kind={kind} existing={id ? source : undefined} start={start} clients={clients.data} allowed={allowed} cards={cards} earlier={earlierItems([...invoices.data, ...estimates.data])} />;
}

function Editor({ kind, existing, start, clients, allowed, cards, earlier }: { kind: Kind; existing?: Invoice | Estimate; start: Form; clients: Client[]; allowed: string[]; cards: boolean; earlier: { description: string; unit_price: number }[] }) {
  const navigate = useNavigate();
  const { userId } = useAccount();
  const [form, setForm] = useState(start);
  const [dirty, setDirty] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [addingClient, setAddingClient] = useState(false);
  const [picking, setPicking] = useState(false);
  const isEstimate = kind === "estimate";
  const invoice = existing && !isEstimate ? (existing as Invoice) : undefined;
  const noun = isEstimate ? "estimate" : "invoice";
  const set = <K extends keyof Form>(key: K, value: Form[K]) => { setDirty(true); setForm((f) => ({ ...f, [key]: value })); };
  const text = (key: "service" | "issue_date" | "due_date" | "discount" | "tax_rate" | "message" | "plan_start" | "plan_end" | "deposit_amount" | "deposit_due") =>
    ({ value: form[key], onChange: (e: { target: { value: string } }) => set(key, e.target.value) });
  const setRow = (key: number, patch: Partial<Row>) => set("rows", form.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const items = useMemo(() => form.rows.map((r) => ({ description: r.description.trim(), quantity: Number(r.quantity), unit_price: Number(r.unit_price) })), [form.rows]);
  const totals = invoiceTotals(items, Number(form.discount), Number(form.tax_rate));
  const monthly = form.plan === "monthly";
  // A client cleared from the list by a reset is still the client on this one.
  const people = clients.map((c) => ({ value: c.id, label: c.company_name }));
  if (existing && !people.some((c) => c.value === existing.client_id)) people.push({ value: existing.client_id, label: existing.clients?.company_name ?? "Client" });

  const save = useSave(async () => {
    const common = {
      client_id: form.client_id, service: form.service.trim(), line_items: items, discount: Number(form.discount || 0), tax_rate: Number(form.tax_rate || 0),
      price: totals.total, issue_date: form.issue_date, message: form.message.trim() || null,
    };
    if (isEstimate) {
      const values = { ...common, valid_until: form.due_date };
      return (existing
        ? await must(supabase.from("estimates").update(values).eq("id", existing.id).eq("owner_user_id", userId).select("id").single())
        : await must(supabase.from("estimates").insert({ ...values, owner_user_id: userId }).select("id").single()))!.id;
    }
    const repeat = form.plan === "repeat";
    const deposit = form.plan === "one_time" && form.deposit;
    const values = {
      ...common, due_date: form.due_date, payment_method: allowed.filter((m) => form.methods.includes(m)).join(","),
      payment_plan: monthly ? "monthly" : "one_time", plan_start_date: monthly ? form.plan_start : null, plan_end_date: monthly && form.plan_end ? form.plan_end : null,
      repeat_monthly: repeat, repeat_day: repeat && invoice && form.issue_date === invoice.issue_date ? invoice.repeat_day : null,
      deposit_required: deposit, deposit_amount: deposit ? Number(form.deposit_amount) : null, deposit_due_date: deposit ? form.deposit_due : null,
    };
    return (invoice
      ? await must(supabase.from("invoices").update(values).eq("id", invoice.id).eq("owner_user_id", userId).select("id").single())
      : await must(supabase.from("invoices").insert({ ...values, status: "draft", owner_user_id: userId }).select("id").single()))!.id;
  }, {
    success: () => (existing ? "Changes saved" : `Saved. Now send it to your client.`),
    onSuccess: (newId) => { setDirty(false); navigate(`/home-office/${noun}s/${newId}`, { replace: true }); },
  });
  useUnsavedGuard(dirty && !save.isSuccess);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.client_id) next.client = "Please choose who it is for.";
    if (!form.service.trim()) next.service = "Please say what it is for.";
    if (!form.issue_date) next.issue_date = "Please choose a date.";
    if (!form.due_date) next.due_date = "Please choose a date.";
    else if (form.due_date < form.issue_date) next.due_date = `This can't be before the ${noun} date.`;
    form.rows.forEach((r) => {
      if (!r.description.trim()) next[`d${r.key}`] = "Please type what it is.";
      if (!(Number(r.quantity) > 0)) next[`q${r.key}`] = "More than 0";
      if (r.unit_price === "" || !(Number(r.unit_price) >= 0)) next[`p${r.key}`] = "Enter a price";
    });
    if (Number(form.discount) < 0 || Number(form.discount) > totals.subtotal) next.discount = "Between $0 and the subtotal.";
    if (Number(form.tax_rate) < 0 || Number(form.tax_rate) > 100) next.tax_rate = "Between 0 and 100.";
    if (!(totals.total > 0) && !Object.keys(next).length) next.total = "The total needs to be more than $0.";
    if (isEstimate) return next;
    if (!form.methods.length) next.methods = "Choose at least one way to pay.";
    if (monthly && !form.plan_start) next.plan_start = "Please choose a date.";
    if (monthly && form.plan_end && form.plan_end < form.plan_start) next.plan_end = "The end can't be before the start.";
    if (form.plan === "one_time" && form.deposit) {
      if (!(Number(form.deposit_amount) > 0) || Number(form.deposit_amount) >= totals.total) next.deposit_amount = "More than $0 and less than the total.";
      if (!form.deposit_due) next.deposit_due = "Choose a date.";
    }
    return next;
  };
  const errors = attempted ? validate() : {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (Object.keys(validate()).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"]')?.focus());
      return;
    }
    save.mutate();
  };
  const addEarlier = (i: { description: string; unit_price: number }) => {
    const row = newRow({ description: i.description, unit_price: String(i.unit_price) });
    set("rows", [...form.rows.filter((r) => r.description.trim() || r.unit_price !== ""), row]);
    setPicking(false);
  };

  const number = existing ? ("invoice_number" in existing ? existing.invoice_number : (existing as Estimate).estimate_number) : null;
  const plans: { value: Plan; label: string }[] = [
    { value: "one_time", label: "Just once" }, { value: "repeat", label: "Make a new one every month" }, ...(cards ? [{ value: "monthly" as const, label: "Charge their card every month" }] : []),
  ];
  const extras = (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Discount in dollars" error={errors.discount}>{(p) => <input {...p} {...text("discount")} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" className={inputCls} />}</Field>
        <Field label="Tax percent" error={errors.tax_rate}>{(p) => <input {...p} {...text("tax_rate")} type="number" inputMode="decimal" min="0" max="100" step="0.001" placeholder="0" className={inputCls} />}</Field>
      </div>
      {!isEstimate && form.plan === "one_time" && (
        <div>
          <label className="flex items-center gap-3 text-base"><Checkbox className={tickCls} checked={form.deposit} onCheckedChange={(v) => set("deposit", v === true)} />Ask for part of the money first (deposit)</label>
          {form.deposit && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="How much first?" error={errors.deposit_amount}>{(p) => <input {...p} {...text("deposit_amount")} type="number" inputMode="decimal" min="0" step="0.01" className={inputCls} />}</Field>
              <Field label="Pay the deposit by" error={errors.deposit_due}>{(p) => <input {...p} {...text("deposit_due")} type="date" className={inputCls} />}</Field>
            </div>
          )}
        </div>
      )}
      <Field label="Message to your client" optional>{(p) => <textarea {...p} {...text("message")} rows={3} maxLength={2000} className={areaCls} />}</Field>
    </div>
  );
  const more = (
    <More label={isEstimate ? "Add a discount, tax or message" : "Add a discount, tax, deposit or message"} start={!!(form.discount || form.tax_rate || form.deposit || form.message)} force={!!(errors.discount || errors.tax_rate || errors.deposit_amount || errors.deposit_due)}>{extras}</More>
  );

  return (
    <>
      <PageHeader title={existing ? `Change ${number}` : isEstimate ? "Make an estimate" : "Make an invoice"}
        description={existing ? undefined : isEstimate ? "Tell a client what a job will cost. They can say yes or no." : "Fill in the boxes, then press Save invoice."}
        back={existing ? { to: `/home-office/${noun}s/${existing.id}`, label: number ?? "it" } : { to: isEstimate ? "/home-office/invoices?view=estimates" : "/home-office/invoices", label: isEstimate ? "Estimates" : "Invoices" }} />
      <form onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-6">
          <Panel title="Who and when">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Who is it for?" error={errors.client} className="sm:col-span-2">
                {(p) => people.length === 0 ? (
                  <Button {...p} type="button" variant="soft" className="w-full" onClick={() => setAddingClient(true)}>Add your first client</Button>
                ) : (
                  <div className="flex gap-2">
                    <Choice {...p} value={form.client_id} onChange={(v) => set("client_id", v)} placeholder="Choose a client" options={people} />
                    <Button type="button" variant="soft" className="shrink-0" onClick={() => setAddingClient(true)}>Add new</Button>
                  </div>
                )}
              </Field>
              <Field label="What is it for?" error={errors.service} className="sm:col-span-2">{(p) => <input {...p} {...text("service")} maxLength={160} className={inputCls} />}</Field>
              <Field label={isEstimate ? "Estimate date" : "Invoice date"} error={errors.issue_date}>{(p) => <input {...p} {...text("issue_date")} type="date" className={inputCls} />}</Field>
              <Field label={isEstimate ? "Price is good until" : "Pay by"} error={errors.due_date}>{(p) => <input {...p} {...text("due_date")} type="date" className={inputCls} />}</Field>
            </div>
          </Panel>

          <Panel title={isEstimate ? "What will it cost?" : "What are you charging for?"} description={monthly || form.plan === "repeat" ? "Put in what you charge each month." : undefined}>
            <div className="space-y-4">
              {form.rows.map((r, n) => (
                <div key={r.key} className="grid grid-cols-[6rem_minmax(0,1fr)_auto] items-end gap-3 border-b border-border pb-5 last:border-0 last:pb-0 sm:grid-cols-[6rem_9rem_minmax(0,1fr)_auto]">
                  <div className="col-span-3 sm:col-span-4">
                    <input aria-label={`Item ${n + 1} description`} aria-invalid={!!errors[`d${r.key}`]} value={r.description} maxLength={300} placeholder="What did you do or sell?" onChange={(e) => setRow(r.key, { description: e.target.value })} className={inputCls} />
                    {errors[`d${r.key}`] && <p className="mt-1 text-base text-destructive">{errors[`d${r.key}`]}</p>}
                  </div>
                  <div>
                    <span aria-hidden className="mb-1 block text-base text-foreground/70">How many</span>
                    <input aria-label={`Item ${n + 1} how many`} aria-invalid={!!errors[`q${r.key}`]} type="number" inputMode="decimal" min="0" step="any" value={r.quantity} onChange={(e) => setRow(r.key, { quantity: e.target.value })} className={cn(inputCls, "tabular-nums")} />
                    {errors[`q${r.key}`] && <p className="mt-1 text-base text-destructive">{errors[`q${r.key}`]}</p>}
                  </div>
                  <div>
                    <span aria-hidden className="mb-1 block text-base text-foreground/70">Price each</span>
                    <input aria-label={`Item ${n + 1} price each`} aria-invalid={!!errors[`p${r.key}`]} type="number" inputMode="decimal" min="0" step="0.01" value={r.unit_price} placeholder="0.00" onChange={(e) => setRow(r.key, { unit_price: e.target.value })} className={cn(inputCls, "tabular-nums")} />
                    {errors[`p${r.key}`] && <p className="mt-1 text-base text-destructive">{errors[`p${r.key}`]}</p>}
                  </div>
                  <p className="col-span-2 flex h-12 items-center gap-1.5 text-base font-medium tabular-nums sm:col-span-1 sm:justify-end"><span className="font-normal text-foreground/70">Total </span>{formatMoney(lineTotal({ quantity: Number(r.quantity), unit_price: Number(r.unit_price) }))}</p>
                  <Button type="button" variant="quiet" className="w-12 p-0" disabled={form.rows.length === 1} aria-label={`Remove item ${n + 1}`} onClick={() => set("rows", form.rows.filter((x) => x.key !== r.key))}><X aria-hidden /></Button>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button type="button" variant="soft" onClick={() => set("rows", [...form.rows, newRow()])}>Add another line</Button>
              {earlier.length > 0 && <Button type="button" variant="soft" onClick={() => setPicking(true)}>Pick something I charged before</Button>}
            </div>
            {isEstimate && <div className="mt-4">{more}</div>}
          </Panel>

          {!isEstimate && (
            <Panel title="How they pay">
              <div className="grid gap-5">
                <div>
                  <Segmented label="How often" value={form.plan} onChange={(v) => set("plan", v)} options={plans} />
                  {form.plan === "repeat" && <p className="mt-3 text-base text-foreground/70">Each month we make the next one for you. You look it over and press send.</p>}
                </div>
                {monthly && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="First payment date" error={errors.plan_start}>{(p) => <input {...p} {...text("plan_start")} type="date" className={inputCls} />}</Field>
                    <Field label="Last payment date" optional error={errors.plan_end} hint="Leave empty to keep going until you stop it.">{(p) => <input {...p} {...text("plan_end")} type="date" className={inputCls} />}</Field>
                  </div>
                )}
                <fieldset>
                  <legend className="mb-2.5 text-base font-medium">They can pay with</legend>
                  <div className="flex flex-wrap gap-x-6 gap-y-3 text-base">
                    {allowed.map((m) => <label key={m} className="flex items-center gap-3"><Checkbox className={tickCls} checked={form.methods.includes(m)} onCheckedChange={(v) => set("methods", v === true ? [...form.methods, m] : form.methods.filter((x) => x !== m))} />{PAY_LABELS[m]}</label>)}
                  </div>
                  {errors.methods && <p className="mt-2 text-base text-destructive">{errors.methods}</p>}
                  {!allowed.includes("zelle") && !allowed.includes("cashapp") && <p className="mt-3 text-base text-foreground/70">To take Zelle or Cash App, <Link to="/home-office/settings" className="underline underline-offset-4">set it up in Settings</Link>.</p>}
                </fieldset>
                {more}
              </div>
            </Panel>
          )}
        </div>

        <aside className="lg:sticky lg:top-28">
          <Panel title="Total">
            <div className="space-y-4">
              <dl className="space-y-2 text-lg tabular-nums">
                {(totals.discount > 0 || totals.tax > 0) && <div className="flex justify-between gap-3"><dt className="text-foreground/70">Before discount and tax</dt><dd>{formatMoney(totals.subtotal)}</dd></div>}
                {totals.discount > 0 && <div className="flex justify-between"><dt className="text-foreground/70">Discount</dt><dd>−{formatMoney(totals.discount)}</dd></div>}
                {totals.tax > 0 && <div className="flex justify-between"><dt className="text-foreground/70">Tax</dt><dd>{formatMoney(totals.tax)}</dd></div>}
                <div className="flex items-baseline justify-between border-t border-border pt-3 text-base font-semibold"><dt>{form.plan === "one_time" || isEstimate ? "Total" : "Each month"}</dt><dd className="font-display text-xl">{formatMoney(totals.total)}</dd></div>
              </dl>
              {errors.total && <p className="text-base text-destructive">{errors.total}</p>}
              {!isEstimate && form.methods.includes("stripe") && totals.total > 0 && <p className="text-base leading-relaxed text-foreground/70">Paying by card adds a {formatMoney(processingFee(totals.total))} card fee{monthly ? " each month" : ""}{form.methods.length > 1 ? ". The other ways have no fee" : ""}.</p>}
              <div className="grid gap-2 pt-1">
                <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : existing ? "Save changes" : `Save ${noun}`}</Button>
                {!existing && <p className="text-base text-foreground/70">You can check it before it goes to your client.</p>}
              </div>
              {Object.keys(errors).length > 0 && <p role="alert" className="text-base text-destructive">Please fix the boxes marked in red.</p>}
            </div>
          </Panel>
        </aside>
      </form>
      <ClientDialog open={addingClient} onOpenChange={setAddingClient} onSaved={(cid) => set("client_id", cid)} />
      <FormDialog open={picking} onOpenChange={setPicking} title="What did you do or sell?" description="Things you charged for before, with the last price you used.">
        <ul className="mt-2 divide-y divide-border border-y border-border">
          {earlier.slice(0, 50).map((i) => (
            <li key={i.description}><button type="button" onClick={() => addEarlier(i)} className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-lg hover:bg-secondary"><span className="min-w-0 break-words">{i.description}</span><span className="shrink-0 font-medium tabular-nums">{formatMoney(i.unit_price)}</span></button></li>
          ))}
        </ul>
      </FormDialog>
    </>
  );
}
