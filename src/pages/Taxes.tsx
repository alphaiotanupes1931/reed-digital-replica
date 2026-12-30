import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { callFunction, fetchAll, must, useAccount, useInvoices, useSave } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, formatMonth, friendlyError, daysInMonth, addMonths, sumMoney, todayISO, toISODate } from "@/lib/home-office";
import { Choice, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, Stepper, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type Income = Tables<"tax_income_entries">;
type Expense = Tables<"tax_expenses">;
type Mileage = Tables<"tax_mileage_entries">;
type Reminder = Tables<"tax_reminders">;
type W2 = Tables<"tax_w2_documents">;
type TableName = "tax_income_entries" | "tax_expenses" | "tax_mileage_entries" | "tax_reminders";

/** IRS standard business mileage rates, dollars per mile. */
const MILEAGE_RATE: Record<string, number> = { "2024": 0.67, "2025": 0.7, "2026": 0.725 };
const LATEST_RATE = 0.725;
const TABS = ["Income", "Expenses", "Mileage", "W-2 forms", "Reminders", "Calendar"] as const;
type Tab = (typeof TABS)[number];
const EXPENSE_CATEGORIES = ["Equipment", "Software", "Office", "Meals", "Travel", "Utilities", "Marketing", "Other"];

function useTaxData() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "taxes"],
    queryFn: async () => {
      await must(supabase.rpc("sync_invoice_income", { _tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York" }));
      const all = <T,>(table: TableName | "tax_w2_documents", order: string, ascending = false) =>
        fetchAll<T>((a, b) => supabase.from(table).select("*", { count: "exact" }).eq("owner_user_id", userId).order(order as "id", { ascending }).order("id").range(a, b) as never);
      const [income, expenses, mileage, reminders, w2] = await Promise.all([
        all<Income>("tax_income_entries", "entry_date"), all<Expense>("tax_expenses", "entry_date"), all<Mileage>("tax_mileage_entries", "entry_date"),
        all<Reminder>("tax_reminders", "due_date", true), all<W2>("tax_w2_documents", "year"),
      ]);
      return { income, expenses, mileage, reminders, w2 };
    },
  });
}

export default function Taxes() {
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  const data = useTaxData();
  const invoices = useInvoices();
  const thisYear = todayISO().slice(0, 4);
  const [year, setYear] = useState(thisYear);
  const [tab, setTab] = useState<Tab>("Income");
  const [stripeOpen, setStripeOpen] = useState(false);

  const pulled = useRef(false);
  const usesStripe = profile?.stripe_income_choice === "stripe";
  const [pullError, setPullError] = useState("");
  useEffect(() => {
    if (!usesStripe || pulled.current) return;
    pulled.current = true;
    callFunction<{ inserted?: number }>("stripe-income-pull")
      .then((r) => { if (r.inserted) qc.invalidateQueries({ queryKey: ["ho", userId, "taxes"] }); })
      .catch((e) => setPullError(friendlyError(e)));
  }, [usesStripe, qc, userId]);

  const choose = useSave(async ({ choice, key }: { choice: "stripe" | "manual"; key?: string }) => {
    await must(supabase.from("profiles").update({
      stripe_income_choice: choice, stripe_income_key: choice === "stripe" ? key : null,
      stripe_income_connected_at: choice === "stripe" ? new Date().toISOString() : null, stripe_income_last_synced_at: null,
    }).eq("user_id", userId).select("user_id").single());
    if (choice === "stripe") {
      try { await callFunction("stripe-income-pull"); } catch (e) {
        await must(supabase.from("profiles").update({ stripe_income_choice: null, stripe_income_key: null, stripe_income_connected_at: null }).eq("user_id", userId).select("user_id").single());
        throw e;
      }
    }
    await qc.invalidateQueries({ queryKey: ["account"] });
  }, { success: (v) => (v.choice === "stripe" ? "Stripe connected" : "You'll add income yourself"), onSuccess: () => { setPullError(""); setStripeOpen(false); } });

  const d = data.data;
  const inYear = <T extends { entry_date: string }>(rows: T[] = []) => rows.filter((r) => r.entry_date.startsWith(year));
  const income = inYear(d?.income), expenses = inYear(d?.expenses), mileage = inYear(d?.mileage);
  const reminders = (d?.reminders ?? []).filter((r) => !r.due_date || r.due_date.startsWith(year));
  const w2 = (d?.w2 ?? []).filter((w) => String(w.year) === year);
  const rate = MILEAGE_RATE[year] ?? LATEST_RATE;
  const miles = mileage.reduce((s, m) => s + Number(m.miles), 0);
  const spent = sumMoney(expenses.map((e) => Number(e.amount)));
  const totals = { income: sumMoney(income.map((i) => Number(i.amount))), deductible: sumMoney([spent, miles * rate]) };
  const years = Array.from({ length: 5 }, (_, i) => String(Number(thisYear) - i));

  return (
    <>
      <PageHeader title={<>Taxes <span className="text-brand-ink">{year}</span></>} description="Keep the year's records in one place, ready for your accountant."
        actions={<Choice aria-label="Tax year" value={year} onChange={setYear} options={years} className="h-10 w-28 rounded-full" />} />
      {!profile?.stripe_income_choice && (
        <Panel className="mb-6" title="Do you take business payments with Stripe?" description="Connect it and every charge is added to your income. Zelle, Cash App and cash are always added by you.">
          <div className="flex flex-wrap gap-2"><Button variant="ink" onClick={() => setStripeOpen(true)}>Connect Stripe</Button><Button variant="soft" disabled={choose.isPending} onClick={() => choose.mutate({ choice: "manual" })}>No, I'll add income myself</Button></div>
        </Panel>
      )}
      {pullError && <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-5 py-3.5 text-sm"><span>Stripe income couldn't be updated. {pullError}</span><Button variant="soft" className="h-8 text-[13px]" onClick={() => setStripeOpen(true)}>Update key</Button></div>}
      {data.isError ? <Panel><ErrorState error={data.error} retry={() => data.refetch()} /></Panel> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Business income" value={d ? formatMoney(totals.income) : "…"} />
            <Stat label="Expenses" value={d ? formatMoney(spent) : "…"} />
            <Stat label="Mileage" value={d ? `${miles.toLocaleString("en-US", { maximumFractionDigits: 1 })} mi` : "…"} detail={`${(rate * 100).toFixed(1).replace(".0", "")}¢ per mile`} />
            <Stat label="Estimated deductions" value={d ? formatMoney(totals.deductible) : "…"} detail="Expenses plus mileage" />
          </div>
          <AccountantPanel message={`${year} so far: income ${formatMoney(totals.income)}, expenses ${formatMoney(spent)}, ${miles.toFixed(0)} miles, ${w2.length} W-2 on file.`} />
          <div className="mb-4 mt-8"><Segmented label="Tax records" value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t, label: t }))} /></div>
          {!d ? <Panel flush><ListSkeleton /></Panel> : (
            <>
              {tab === "Income" && (
                <Records table="tax_income_entries" title="Business income" noun="income" rows={income} empty="Paid invoices are added for you. Add anything else you were paid."
                  headerAction={profile?.stripe_income_choice && <Button variant="quiet" className="h-8 text-[13px]" onClick={() => (usesStripe ? choose.mutate({ choice: "manual" }) : setStripeOpen(true))}>{usesStripe ? "Disconnect Stripe" : "Connect Stripe"}</Button>}
                  fields={[{ key: "source", label: "Source", required: true, wide: true }, { key: "amount", label: "Amount", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "date_precision", label: "Date is", type: "choice", options: [{ value: "day", label: "Exact day" }, { value: "month", label: "Month only" }], initial: "day" }, { key: "notes", label: "Notes" }]}
                  line={(r) => ({ title: r.source, detail: [r.date_precision === "month" ? formatMonth(r.entry_date.slice(0, 7)) : formatDate(r.entry_date), r.invoice_id ? "From an invoice" : r.stripe_charge_id ? "From Stripe" : null, r.notes?.startsWith("http") ? null : r.notes], value: formatMoney(r.amount) })} />
              )}
              {tab === "Expenses" && (
                <Records table="tax_expenses" title="Expenses and write-offs" noun="expense" rows={expenses} empty="Record what you spend on the business as you go."
                  fields={[{ key: "description", label: "What was it?", required: true, wide: true }, { key: "amount", label: "Amount", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "category", label: "Category", type: "choice", options: EXPENSE_CATEGORIES.map((v) => ({ value: v, label: v })), initial: "Equipment" }, { key: "receipt_note", label: "Receipt note" }]}
                  line={(r) => ({ title: r.description, detail: [formatDate(r.entry_date), r.category, r.receipt_note], value: formatMoney(r.amount) })} />
              )}
              {tab === "Mileage" && (
                <Records table="tax_mileage_entries" title="Mileage" noun="trip" rows={mileage} empty="Log business trips. Commuting doesn't count."
                  fields={[{ key: "purpose", label: "Purpose", required: true, wide: true }, { key: "miles", label: "Miles", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "gas_amount", label: "Gas", type: "number" }, { key: "vehicle", label: "Vehicle" }]}
                  line={(r) => ({ title: r.purpose, detail: [formatDate(r.entry_date), r.vehicle, Number(r.gas_amount) ? `${formatMoney(r.gas_amount)} gas` : null], value: `${Number(r.miles).toFixed(1)} mi` })} />
              )}
              {tab === "W-2 forms" && <W2Forms rows={w2} year={year} />}
              {tab === "Reminders" && (
                <Records table="tax_reminders" title="Tax reminders" noun="reminder" rows={reminders} empty="Add quarterly estimates and other tax dates."
                  fields={[{ key: "title", label: "What's due", required: true, wide: true }, { key: "amount", label: "Amount", type: "number" }, { key: "due_date", label: "Due date", type: "date" }, { key: "notes", label: "Notes", wide: true }]}
                  line={(r) => ({ title: r.title, detail: [r.paid ? "Paid" : r.due_date && r.due_date < todayISO() ? "Past due" : null, r.due_date ? formatDate(r.due_date) : "No date", r.notes], value: formatMoney(r.amount), done: r.paid })} />
              )}
              {tab === "Calendar" && (invoices.isError ? <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel> : <TaxCalendar year={year} events={[
                ...d.reminders.filter((r) => r.due_date).map((r) => ({ date: r.due_date!, kind: r.paid ? "Tax paid" : "Tax due", label: r.title, amount: Number(r.amount), to: "" })),
                ...(invoices.data ?? []).filter((i) => i.status !== "draft" && !i.deactivated).map((i) => i.status === "paid" && i.paid_at
                  ? { date: toISODate(new Date(i.paid_at)), kind: "Invoice paid", label: `${i.invoice_number} · ${i.clients?.company_name ?? i.service}`, amount: billedAmount(i), to: `/home-office/invoices/${i.id}` }
                  : { date: i.due_date, kind: "Invoice due", label: `${i.invoice_number} · ${i.clients?.company_name ?? i.service}`, amount: billedAmount(i), to: `/home-office/invoices/${i.id}` }),
              ]} />)}
            </>
          )}
        </>
      )}
      <StripeDialog open={stripeOpen} onOpenChange={setStripeOpen} busy={choose.isPending} onSave={(key) => choose.mutate({ choice: "stripe", key })} />
    </>
  );
}

function StripeDialog({ open, onOpenChange, busy, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; onSave: (key: string) => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (!open) { setKey(""); setError(""); } }, [open]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Connect Stripe" description="A restricted key lets the Home Office read your charges and nothing else.">
      <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
        <li>Open <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-4">your Stripe API keys</a>.</li>
        <li>Create a restricted key with Read access to Charges.</li>
        <li>Copy the key and paste it here.</li>
      </ol>
      <form noValidate className="mt-3 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (!/^(sk|rk)_(live|test)_\w+$/.test(key.trim())) return setError("A Stripe key starts with rk_ or sk_."); setError(""); onSave(key.trim()); }}>
        <Field label="Stripe key" error={error} hint="You can revoke it in Stripe at any time.">{(p) => <input {...p} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className={inputCls} />}</Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={busy}>{busy ? "Connecting…" : "Connect"}</Button></div>
      </form>
    </FormDialog>
  );
}

function AccountantPanel({ message }: { message: string }) {
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const linked = profile?.linked_accountant_id;
  const link = useQuery({
    queryKey: ["ho", userId, "accountant", linked], enabled: !!linked,
    queryFn: async () => {
      const [row, names] = await Promise.all([
        must(supabase.from("accountant_clients").select("status").eq("accountant_user_id", linked!).eq("client_user_id", userId).maybeSingle()),
        must(supabase.rpc("linked_profile_names")),
      ]);
      const who = names?.find((n) => n.user_id === linked);
      return { status: row?.status ?? "removed", name: who?.business_name || who?.full_name || "Your accountant" };
    },
  });
  const connect = useSave(async () => { await must(supabase.rpc("connect_accountant_by_id", { _accountant_id: code.trim() })); await qc.invalidateQueries({ queryKey: ["account"] }); }, { success: "Request sent", onSuccess: () => { setOpen(false); setCode(""); } });
  const notify = useSave(async () => {
    await must(supabase.rpc("notify_my_accountant", { _message: message }));
    await must(supabase.from("profiles").update({ last_accountant_notified_at: new Date().toISOString() }).eq("user_id", userId).select("user_id").single());
    await qc.invalidateQueries({ queryKey: ["account"] });
  }, { success: "Your accountant has been notified" });
  const status = link.data?.status;
  return (
    <Panel>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[15px] font-medium">{!linked ? "No accountant connected" : link.isPending ? "Checking…" : link.isError ? "Accountant unavailable" : link.data.name}</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{!linked ? "Connect with the ID your accountant gives you." : status === "pending" ? "Waiting for them to accept" : status === "active" ? (profile?.last_accountant_notified_at ? `Last notified ${formatDate(profile.last_accountant_notified_at)}` : "Connected, not notified yet") : status ? "No longer connected" : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="quiet" asChild><Link to="/home-office/accounting">Share records</Link></Button>
          <Button variant="soft" onClick={() => setOpen(true)}>{linked ? "Change" : "Connect accountant"}</Button>
          {status === "active" && <Button variant="ink" disabled={notify.isPending} onClick={() => notify.mutate()}>{notify.isPending ? "Sending…" : "Notify accountant"}</Button>}
        </div>
      </div>
      <FormDialog open={open} onOpenChange={setOpen} title="Connect your accountant" description="Ask for their accountant ID. It starts with A-.">
        <form className="mt-2 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (code.trim()) connect.mutate(); }}>
          <Field label="Accountant ID">{(p) => <input {...p} value={code} maxLength={12} placeholder="A-XXXXXX" autoFocus onChange={(e) => setCode(e.target.value.toUpperCase())} className={inputCls} />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={connect.isPending || !code.trim()}>{connect.isPending ? "Sending…" : "Send request"}</Button></div>
        </form>
      </FormDialog>
    </Panel>
  );
}

interface RecordField { key: string; label: string; type?: "text" | "number" | "date" | "choice"; required?: boolean; wide?: boolean; options?: { value: string; label: string }[]; initial?: string }
interface Line { title: string; detail: (string | null | undefined | false)[]; value: string; done?: boolean }
type AnyRow = Income | Expense | Mileage | Reminder;

function Records<T extends AnyRow>({ table, title, noun, rows, fields, line, empty, headerAction }: { table: TableName; title: string; noun: string; rows: T[]; fields: RecordField[]; line: (r: T) => Line; empty: string; headerAction?: ReactNode }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const open = (row: T | "new") => {
    setAttempted(false);
    setForm(Object.fromEntries(fields.map((f) => [f.key, row === "new" ? f.initial ?? (f.type === "date" && f.required ? todayISO() : "") : String((row as Record<string, unknown>)[f.key] ?? "")])));
    setEditing(row);
  };
  const save = useSave(async () => {
    const values = Object.fromEntries(fields.map((f) => [f.key, f.type === "number" ? Number(form[f.key] || 0) : form[f.key].trim() || null]));
    if (editing === "new") await must(supabase.from(table).insert({ ...values, owner_user_id: userId } as never));
    else await must(supabase.from(table).update(values as never).eq("id", editing!.id).eq("owner_user_id", userId).select("id").single());
  }, { success: editing === "new" ? "Added" : "Changes saved", onSuccess: () => setEditing(null) });
  const togglePaid = useSave((r: Reminder) => must(supabase.from("tax_reminders").update({ paid: !r.paid }).eq("id", r.id).eq("owner_user_id", userId).select("id").single()));
  const remove = useSave(async (r: T) => {
    // Income that came from an invoice would be added again unless the invoice is told to stay out.
    if ("invoice_id" in r && r.invoice_id) await must(supabase.from("invoices").update({ tax_excluded: true }).eq("id", r.invoice_id).eq("owner_user_id", userId));
    await must(supabase.from(table).delete().eq("id", r.id).eq("owner_user_id", userId));
  }, { success: "Deleted" });
  const validate = () => {
    const next: Record<string, string> = {};
    for (const f of fields) {
      if (f.required && !form[f.key].trim()) next[f.key] = "This is required.";
      else if (f.type === "number" && form[f.key] && !(Number(form[f.key]) >= 0)) next[f.key] = "Enter 0 or more.";
    }
    return next;
  };
  const errors = attempted && editing ? validate() : {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!Object.keys(validate()).length) save.mutate();
  };
  return (
    <Panel flush title={title} action={<div className="flex gap-1.5">{headerAction}<Button variant="soft" className="h-8 text-[13px]" onClick={() => open("new")}>Add {noun}</Button></div>}>
      {rows.length === 0 ? <EmptyState title={`No ${title.toLowerCase()} for this year`} body={empty} action={<Button variant="ink" onClick={() => open("new")}>Add {noun}</Button>} /> : (
        <ul className="divide-y divide-border/70">
          {rows.map((r) => {
            const l = line(r);
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-4 md:px-6">
                {table === "tax_reminders" && <Checkbox className="mt-0.5 h-5 w-5 rounded-md border-input data-[state=checked]:border-success data-[state=checked]:bg-success data-[state=checked]:text-background" checked={l.done} disabled={togglePaid.isPending} aria-label={`${l.title} paid`} onCheckedChange={() => togglePaid.mutate(r as Reminder)} />}
                <div className="min-w-0 flex-1 basis-40"><p className={cn("break-words text-[15px] font-medium", l.done && "text-muted-foreground line-through")}>{l.title}</p><p className="mt-0.5 text-[13px] text-muted-foreground">{l.detail.filter(Boolean).join(" · ")}</p></div>
                <p className="text-[15px] font-medium tabular-nums">{l.value}</p>
                <div className="flex w-full justify-end sm:w-auto">
                  <Button variant="quiet" className="h-8 px-3 text-[13px]" aria-label={`Edit ${l.title}`} onClick={() => open(r)}>Edit</Button>
                  <Button variant="danger" className="h-8 px-3 text-[13px]" aria-label={`Delete ${l.title}`} disabled={remove.isPending} onClick={async () => { if (await confirm({ title: `Delete ${l.title}?`, body: "invoice_id" in r && r.invoice_id ? "It comes out of your tax records. The invoice itself isn't changed." : "This can't be undone.", confirm: "Delete" })) remove.mutate(r); }}>Delete</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <FormDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? `Add ${noun}` : `Edit ${noun}`} description="Saved to your tax records.">
        <form onSubmit={submit} noValidate className="mt-2 grid gap-4 sm:grid-cols-2">
          {fields.map((f, n) => (
            <Field key={f.key} label={f.label} optional={!f.required && f.type !== "choice"} error={errors[f.key]} className={f.wide ? "sm:col-span-2" : undefined}>
              {(p) => f.type === "choice" ? <Choice {...p} value={form[f.key]} onChange={(v) => setForm({ ...form, [f.key]: v })} options={f.options!} />
                : <input {...p} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} step={f.type === "number" ? "0.01" : undefined} maxLength={300} autoFocus={n === 0} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className={inputCls} />}
            </Field>
          ))}
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="quiet" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button></div>
        </form>
      </FormDialog>
    </Panel>
  );
}

function W2Forms({ rows, year }: { rows: W2[]; year: string }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [employer, setEmployer] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const upload = useSave(async () => {
    const path = `${userId}/${year}/${Date.now()}-${file!.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const up = await supabase.storage.from("w2-forms").upload(path, file!, { contentType: file!.type });
    if (up.error) throw up.error;
    try {
      await must(supabase.from("tax_w2_documents").insert({ owner_user_id: userId, year: Number(year), employer: employer.trim(), notes: notes.trim() || null, file_path: path, file_name: file!.name, mime_type: file!.type || null, size_bytes: file!.size }));
    } catch (e) { await supabase.storage.from("w2-forms").remove([path]); throw e; }
  }, { success: "W-2 uploaded", onSuccess: () => { setOpen(false); setEmployer(""); setNotes(""); setFile(null); } });
  const remove = useSave(async (r: W2) => {
    await must(supabase.from("tax_w2_documents").delete().eq("id", r.id).eq("owner_user_id", userId).select("id").single());
    const { error } = await supabase.storage.from("w2-forms").remove([r.file_path]);
    if (error) throw error;
  }, { success: "W-2 deleted" });
  const download = async (r: W2) => {
    const { data, error } = await supabase.storage.from("w2-forms").createSignedUrl(r.file_path, 60, { download: r.file_name });
    if (error) return toast.error("That file couldn't be opened. Please try again.");
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.click();
  };
  return (
    <Panel flush title={`W-2 forms for ${year}`} action={<Button variant="soft" className="h-8 text-[13px]" onClick={() => setOpen(true)}>Upload W-2</Button>}>
      {rows.length === 0 ? <EmptyState title="No W-2 forms on file" body="Upload a PDF or photo and it's ready for your accountant." action={<Button variant="ink" onClick={() => setOpen(true)}>Upload W-2</Button>} /> : (
        <ul className="divide-y divide-border/70">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4 md:px-6">
            <div className="min-w-0 flex-1 basis-48"><p className="text-[15px] font-medium">{r.employer}</p><p className="truncate text-[13px] text-muted-foreground">{[r.file_name, r.notes].filter(Boolean).join(" · ")}</p></div>
            <Button variant="quiet" className="h-8 text-[13px]" onClick={() => download(r)}>Download</Button>
            <Button variant="danger" className="h-8 text-[13px]" onClick={async () => { if (await confirm({ title: `Delete the ${r.employer} W-2?`, body: "The file is removed for you and your accountant.", confirm: "Delete" })) remove.mutate(r); }}>Delete</Button>
          </li>))}</ul>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="Upload a W-2" description={`Filed under ${year}. Change the tax year at the top of the page if it's for another one.`}>
        <form noValidate className="mt-2 grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const next: Record<string, string> = {};
          if (!employer.trim()) next.employer = "Enter the employer.";
          if (!file) next.file = "Choose a file.";
          else if (file.size > 15 * 1024 * 1024) next.file = "Use a file smaller than 15 MB.";
          setErrors(next);
          if (!Object.keys(next).length) upload.mutate();
        }}>
          <Field label="Employer" error={errors.employer}>{(p) => <input {...p} value={employer} maxLength={120} onChange={(e) => setEmployer(e.target.value)} className={inputCls} autoFocus />}</Field>
          <Field label="File" error={errors.file} hint="PDF or image, up to 15 MB.">{(p) => <input {...p} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={cn(inputCls, "h-auto py-2.5 file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-[13px]")} />}</Field>
          <Field label="Notes" optional>{(p) => <input {...p} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} className={inputCls} />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={upload.isPending}>{upload.isPending ? "Uploading…" : "Upload"}</Button></div>
        </form>
      </FormDialog>
    </Panel>
  );
}

function TaxCalendar({ events, year }: { year: string; events: { date: string; kind: string; label: string; amount: number; to: string }[] }) {
  const today = todayISO();
  const [month, setMonth] = useState(today.startsWith(year) ? today.slice(0, 7) : `${year}-01`);
  const [selected, setSelected] = useState<string | null>(null);
  const byDate = useMemo(() => {
    const m = new Map<string, typeof events>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);
  const [y, m] = month.split("-").map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const listed = selected ? byDate.get(selected) ?? [] : events.filter((e) => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel>
        <div className="mb-4 flex justify-center"><Stepper unit="month" label={formatMonth(month)} onPrev={() => { setMonth(addMonths(month, -1)); setSelected(null); }} onNext={() => { setMonth(addMonths(month, 1)); setSelected(null); }} /></div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="pb-2 text-xs text-muted-foreground">{d}</span>)}
          {cells.map((d, n) => d === null ? <span key={n} /> : (
            <button key={d} type="button" aria-pressed={selected === d} aria-label={`${formatDate(d)}, ${byDate.get(d)?.length ?? 0} items`} onClick={() => setSelected(selected === d ? null : d)}
              className={cn("flex h-12 flex-col items-center justify-center rounded-xl text-sm tabular-nums transition-colors sm:h-16", selected === d ? "bg-foreground text-background" : "hover:bg-accent", d === today && selected !== d && "font-semibold text-brand-ink")}>
              {Number(d.slice(8))}<span aria-hidden className={cn("mt-1 h-1.5 w-1.5 rounded-full", byDate.has(d) ? "bg-brand" : "bg-transparent")} />
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={selected ? formatDate(selected) : formatMonth(month)}>
        {listed.length === 0 ? <p className="text-sm text-muted-foreground">Nothing on the calendar.</p> : (
          <ul className="space-y-4">{listed.map((e, n) => (
            <li key={n} className="text-sm"><p className="text-[13px] text-muted-foreground">{formatDate(e.date, { month: "short", day: "numeric" })} · {e.kind}</p><p className="flex justify-between gap-3 font-medium">{e.to ? <Link to={e.to} className="min-w-0 truncate underline-offset-4 hover:underline">{e.label}</Link> : <span className="min-w-0 truncate">{e.label}</span>}<span className="tabular-nums">{formatMoney(e.amount)}</span></p></li>
          ))}</ul>
        )}
      </Panel>
    </div>
  );
}
