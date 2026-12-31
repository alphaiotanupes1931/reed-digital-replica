import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { callFunction, fetchAll, must, useAccount, useBudget, useInvoices, useSave } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, formatMonth, friendlyError, daysInMonth, addMonths, paidBusinessExpenses, todayISO, toISODate } from "@/lib/home-office";
import { mileageRate, yearOf, yearReport, yearSheets } from "@/lib/taxes";
import { deliverFile, makeSpreadsheet, removeFiles } from "@/lib/files";
import { reportPdf } from "@/lib/pdf";
import ReceiptField, { Picked, Receipt, saveWithReceipt, SeePhoto } from "@/components/home-office/ReceiptField";
import { Choice, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, Stepper, tickCls, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type Income = Tables<"tax_income_entries">;
type Expense = Tables<"tax_expenses">;
type Mileage = Tables<"tax_mileage_entries">;
type Reminder = Tables<"tax_reminders">;
type W2 = Tables<"tax_w2_documents">;
type TableName = "tax_income_entries" | "tax_expenses" | "tax_mileage_entries" | "tax_reminders";

const TABS = ["Money earned", "Money spent", "Miles driven", "W-2 forms", "Reminders", "Calendar"] as const;
type Tab = (typeof TABS)[number];
const EXPENSE_CATEGORIES = ["Materials", "Equipment", "Software", "Office", "Meals", "Travel", "Utilities", "Marketing", "Contractors", "Insurance", "Fees", "Other"];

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
  const [tab, setTab] = useState<Tab>("Money earned");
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
  const records = { income: d?.income ?? [], expenses: d?.expenses ?? [], mileage: d?.mileage ?? [] };
  const sum = yearOf(records, year);
  // Newest first on screen, oldest first on paper.
  const newest = <T extends { entry_date: string }>(rows: T[]) => [...rows].reverse();
  const income = newest(sum.income) as Income[], expenses = newest(sum.expenses) as Expense[], mileage = newest(sum.mileage) as Mileage[];
  const reminders = (d?.reminders ?? []).filter((r) => !r.due_date || r.due_date.startsWith(year));
  const w2 = (d?.w2 ?? []).filter((w) => String(w.year) === year);
  const rate = mileageRate(year);
  const { miles, spent } = sum;
  const totals = { income: sum.earned, deductible: spent + sum.forMiles };
  const { displayName } = useAccount();
  const keep = useSave(async (kind: "pdf" | "sheet") => {
    const name = `${year} tax records`;
    if (kind === "pdf") await deliverFile(await reportPdf(yearReport(records, year, profile?.business_name || displayName)), `${name}.pdf`);
    else await deliverFile(await makeSpreadsheet(yearSheets(records, year)), `${name}.xlsx`);
  });
  const years = Array.from({ length: 5 }, (_, i) => String(Number(thisYear) - i));

  return (
    <>
      <PageHeader title={<>Taxes <span className="text-brand-ink">{year}</span></>} description="Keep your tax records here, ready for your accountant."
        actions={<Choice aria-label="Tax year" value={year} onChange={setYear} options={years} className="w-32" />} />
      {!profile?.stripe_income_choice && (
        <Panel className="mb-6" title="Do your clients pay you by card through Stripe?" description="If yes, connect it and we add that money for you. If you are not sure, press No.">
          <div className="flex flex-wrap gap-2"><Button variant="ink" onClick={() => setStripeOpen(true)}>Yes, connect Stripe</Button><Button variant="soft" disabled={choose.isPending} onClick={() => choose.mutate({ choice: "manual" })}>No, I will type it in myself</Button></div>
        </Panel>
      )}
      {pullError && <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-5 py-5 text-base"><span>We couldn't get your card payments from Stripe. {pullError}</span><Button variant="soft" onClick={() => setStripeOpen(true)}>Fix this</Button></div>}
      {data.isError ? <Panel><ErrorState error={data.error} retry={() => data.refetch()} /></Panel> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Stat label="Money earned" value={d ? formatMoney(totals.income) : "…"} />
            <Stat label="Money spent" value={d ? formatMoney(spent) : "…"} />
            <Stat label="Miles driven" value={d ? `${miles.toLocaleString("en-US", { maximumFractionDigits: 1 })} miles` : "…"} />
            <Stat label="May lower your taxes" value={d ? formatMoney(totals.deductible) : "…"} detail={`Money spent, plus ${(rate * 100).toFixed(1).replace(".0", "")}¢ a mile`} />
          </div>
          <AccountantPanel message={`${year} so far: income ${formatMoney(totals.income)}, expenses ${formatMoney(spent)}, ${miles.toFixed(0)} miles, ${w2.length} W-2 on file.`} />
          <Panel className="mt-6" title={`Your whole ${year} in one place`} description="Everything on this page, added up by kind. Print it or give it to your accountant.">
            <div className="flex flex-wrap gap-3">
              <Button variant="ink" disabled={!d || keep.isPending} onClick={() => keep.mutate("pdf")}>{keep.isPending ? "Making it…" : "Download to print (PDF)"}</Button>
              <Button variant="soft" disabled={!d || keep.isPending} onClick={() => keep.mutate("sheet")}>Download for Excel</Button>
            </div>
          </Panel>
          <div className="mb-4 mt-8"><Segmented label="Tax records" value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t, label: t }))} /></div>
          {!d ? <Panel flush><ListSkeleton /></Panel> : (
            <>
              {tab === "Money earned" && (
                <Records table="tax_income_entries" title="Money earned" noun="money earned" rows={income} empty="Paid invoices show up here by themselves. Add anything else you were paid."
                  headerAction={profile?.stripe_income_choice && <Button variant="quiet" onClick={() => (usesStripe ? choose.mutate({ choice: "manual" }) : setStripeOpen(true))}>{usesStripe ? "Stop using Stripe" : "Connect Stripe"}</Button>}
                  fields={[{ key: "source", label: "Who paid you?", required: true, wide: true }, { key: "amount", label: "How much?", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "date_precision", label: "Do you know the exact day?", type: "choice", options: [{ value: "day", label: "Yes" }, { value: "month", label: "No, just the month" }], initial: "day" }, { key: "notes", label: "Notes" }]}
                  line={(r) => ({ title: r.source, detail: [r.date_precision === "month" ? formatMonth(r.entry_date.slice(0, 7)) : formatDate(r.entry_date), r.invoice_id ? "From an invoice" : r.stripe_charge_id ? "From Stripe" : null, r.notes?.startsWith("http") ? null : r.notes], value: formatMoney(r.amount) })} />
              )}
              {tab === "Money spent" && <FromTracker year={year} have={d.expenses} />}
              {tab === "Money spent" && sum.byKind.length > 1 && (
                <Panel className="mb-6" title="Added up by kind">
                  <dl className="divide-y divide-border">{sum.byKind.map((k) => <div key={k.label} className="flex justify-between gap-4 py-3 text-lg"><dt>{k.label}</dt><dd className="font-medium tabular-nums">{formatMoney(k.total)}</dd></div>)}</dl>
                </Panel>
              )}
              {tab === "Money spent" && (
                <Records table="tax_expenses" title="Money spent" noun="an expense" rows={expenses} empty="Put in what you spend on your business."
                  fields={[{ key: "description", label: "What was it?", required: true, wide: true }, { key: "amount", label: "How much?", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "category", label: "What kind?", type: "choice", options: EXPENSE_CATEGORIES.map((v) => ({ value: v, label: v })), initial: "Other" }, { key: "receipt_note", label: "Note about the receipt" }]}
                  line={(r) => ({ title: r.description, detail: [formatDate(r.entry_date), r.category, r.receipt_note], value: formatMoney(r.amount) })} />
              )}
              {tab === "Miles driven" && (
                <Records table="tax_mileage_entries" title="Miles driven" noun="a trip" rows={mileage} empty="Put in trips you drove for work. Driving to and from your regular job doesn't count."
                  fields={[{ key: "purpose", label: "Where did you go, and why?", required: true, wide: true }, { key: "miles", label: "How many miles?", type: "number", required: true }, { key: "entry_date", label: "Date", type: "date", required: true }, { key: "gas_amount", label: "Money spent on gas", type: "number" }, { key: "vehicle", label: "Which car or truck?" }]}
                  line={(r) => ({ title: r.purpose, detail: [formatDate(r.entry_date), r.vehicle, Number(r.gas_amount) ? `${formatMoney(r.gas_amount)} gas` : null], value: `${Number(r.miles).toFixed(1)} miles` })} />
              )}
              {tab === "W-2 forms" && <W2Forms rows={w2} year={year} />}
              {tab === "Reminders" && (
                <Records table="tax_reminders" title="Reminders" noun="a reminder" rows={reminders} empty="Add dates when a tax payment is due."
                  fields={[{ key: "title", label: "What do you need to pay?", required: true, wide: true }, { key: "amount", label: "How much?", type: "number" }, { key: "due_date", label: "When is it due?", type: "date" }, { key: "notes", label: "Notes", wide: true }]}
                  line={(r) => ({ title: r.title, detail: [r.paid ? "Paid" : r.due_date && r.due_date < todayISO() ? "Late" : null, r.due_date ? formatDate(r.due_date) : "No date", r.notes], value: formatMoney(r.amount), done: r.paid })} />
              )}
              {tab === "Calendar" && (invoices.isError ? <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel> : <TaxCalendar year={year} events={[
                ...d.reminders.filter((r) => r.due_date).map((r) => ({ date: r.due_date!, kind: r.paid ? "Tax paid" : "Tax due", label: r.title, amount: Number(r.amount), to: "" })),
                ...(invoices.data ?? []).filter((i) => i.status !== "draft" && !i.deactivated).map((i) => i.status === "paid" && i.paid_at
                  ? { date: toISODate(new Date(i.paid_at)), kind: "Invoice paid", label: `${i.invoice_number} · ${i.clients?.company_name ?? i.service}`, amount: billedAmount(i), to: `/home-office/invoices/${i.id}` }
                  : { date: i.due_date, kind: "Invoice to be paid", label: `${i.invoice_number} · ${i.clients?.company_name ?? i.service}`, amount: billedAmount(i), to: `/home-office/invoices/${i.id}` }),
              ]} />)}
            </>
          )}
        </>
      )}
      <StripeDialog open={stripeOpen} onOpenChange={setStripeOpen} busy={choose.isPending} onSave={(key) => choose.mutate({ choice: "stripe", key })} />
    </>
  );
}

/** Business costs already ticked as paid in the tracker, copied here so nobody types them twice. */
function FromTracker({ year, have }: { year: string; have: Expense[] }) {
  const { userId } = useAccount();
  const budget = useBudget();
  const known = new Set(have.map((e) => e.source_key).filter(Boolean));
  const fresh = paidBusinessExpenses(budget.data?.entries ?? [], budget.data?.payments ?? [], year).filter((r) => !known.has(r.source_key));
  const copy = useSave(() => must(supabase.from("tax_expenses").upsert(fresh.map((r) => ({ ...r, owner_user_id: userId })), { onConflict: "owner_user_id,source_key", ignoreDuplicates: true })), { success: "Added to your taxes" });
  if (!fresh.length) return null;
  return (
    <Panel className="mb-6 border-2 border-foreground" title="From your Business Bill Tracker" description={`You marked ${fresh.length === 1 ? "1 business expense" : `${fresh.length} business expenses`} as paid in ${year}, ${formatMoney(fresh.reduce((s, r) => s + r.amount, 0))} in all. Add ${fresh.length === 1 ? "it" : "them"} here? If you already typed any of them in, skip this so they don't count twice.`}>
      <Button variant="ink" disabled={copy.isPending} onClick={() => copy.mutate()}>{copy.isPending ? "Adding…" : fresh.length === 1 ? "Add it to my taxes" : `Add all ${fresh.length} to my taxes`}</Button>
    </Panel>
  );
}

function StripeDialog({ open, onOpenChange, busy, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; onSave: (key: string) => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (!open) { setKey(""); setError(""); } }, [open]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Connect Stripe" description="This lets us see your card payments and nothing else. Need a hand? Write to us from Get Help.">
      <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-foreground/70">
        <li>Open <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-4">your Stripe account</a>. It opens the page called “API keys”.</li>
        <li>Press “Create restricted key” and choose “Read” next to Charges.</li>
        <li>Copy the long code it gives you and paste it in the box.</li>
      </ol>
      <form noValidate className="mt-3 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (!/^(sk|rk)_(live|test)_\w+$/.test(key.trim())) return setError("That doesn't look right. The code starts with rk_ or sk_."); setError(""); onSave(key.trim()); }}>
        <Field label="Paste the code here" error={error} hint="You can turn this off in Stripe any time.">{(p) => <input {...p} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className={inputCls} />}</Field>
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
  const connect = useSave(async () => { await must(supabase.rpc("connect_accountant_by_id", { _accountant_id: code.trim() })); await qc.invalidateQueries({ queryKey: ["account"] }); }, { success: "Sent. They need to say yes.", onSuccess: () => { setOpen(false); setCode(""); } });
  const notify = useSave(async () => {
    await must(supabase.rpc("notify_my_accountant", { _message: message }));
    await must(supabase.from("profiles").update({ last_accountant_notified_at: new Date().toISOString() }).eq("user_id", userId).select("user_id").single());
    await qc.invalidateQueries({ queryKey: ["account"] });
  }, { success: "We told your accountant" });
  const status = link.data?.status;
  return (
    <Panel>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-lg font-medium">{!linked ? "Do you have an accountant?" : link.isPending ? "Checking…" : link.isError ? "Accountant unavailable" : link.data.name}</p>
          <p className="mt-0.5 text-base text-foreground/70">{!linked ? "Connect them here so you can let them know when things are ready." : status === "pending" ? "Waiting for them to say yes" : status === "active" ? (profile?.last_accountant_notified_at ? `You last told them on ${formatDate(profile.last_accountant_notified_at)}` : "Connected") : status ? "No longer connected" : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="quiet" asChild><Link to="/home-office/accounting">Show them my records</Link></Button>
          <Button variant="soft" onClick={() => setOpen(true)}>{linked ? "Change accountant" : "Connect my accountant"}</Button>
          {status === "active" && <Button variant="ink" disabled={notify.isPending} onClick={() => notify.mutate()}>{notify.isPending ? "Sending…" : "Tell my accountant I'm ready"}</Button>}
        </div>
      </div>
      <FormDialog open={open} onOpenChange={setOpen} title="Connect my accountant" description="Ask your accountant for their number. It starts with A-.">
        <form className="mt-2 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (code.trim()) connect.mutate(); }}>
          <Field label="Your accountant's number">{(p) => <input {...p} value={code} maxLength={12} placeholder="A-XXXXXX" autoFocus onChange={(e) => setCode(e.target.value.toUpperCase())} className={inputCls} />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={connect.isPending || !code.trim()}>{connect.isPending ? "Sending…" : "Connect"}</Button></div>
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
  const [photo, setPhoto] = useState<Picked>();
  const photos = table === "tax_expenses";
  const receiptOf = (r: T) => (photos && (r as unknown as Receipt).receipt_path ? (r as unknown as Receipt) : null);
  const open = (row: T | "new") => {
    setPhoto(undefined);
    setAttempted(false);
    setForm(Object.fromEntries(fields.map((f) => [f.key, row === "new" ? f.initial ?? (f.type === "date" && f.required ? todayISO() : "") : String((row as Record<string, unknown>)[f.key] ?? "")])));
    setEditing(row);
  };
  const save = useSave(async () => {
    const values = Object.fromEntries(fields.map((f) => [f.key, f.type === "number" ? Number(form[f.key] || 0) : form[f.key].trim() || null]));
    await saveWithReceipt(userId, editing === "new" ? null : receiptOf(editing!), photo, async (receipt) => {
      if (editing === "new") await must(supabase.from(table).insert({ ...values, ...receipt, owner_user_id: userId } as never));
      else await must(supabase.from(table).update({ ...values, ...receipt } as never).eq("id", editing!.id).eq("owner_user_id", userId).select("id").single());
    });
  }, { success: editing === "new" ? "Added" : "Changes saved", onSuccess: () => setEditing(null) });
  const togglePaid = useSave((r: Reminder) => must(supabase.from("tax_reminders").update({ paid: !r.paid }).eq("id", r.id).eq("owner_user_id", userId).select("id").single()));
  const remove = useSave(async (r: T) => {
    // Income that came from an invoice would be added again unless the invoice is told to stay out.
    if ("invoice_id" in r && r.invoice_id) await must(supabase.from("invoices").update({ tax_excluded: true }).eq("id", r.invoice_id).eq("owner_user_id", userId));
    await must(supabase.from(table).delete().eq("id", r.id).eq("owner_user_id", userId));
    await removeFiles([receiptOf(r)?.receipt_path]).catch((e) => console.warn("Photo not removed:", e.message));
  }, { success: "Deleted" });
  const validate = () => {
    const next: Record<string, string> = {};
    for (const f of fields) {
      if (f.required && !form[f.key].trim()) next[f.key] = "Please fill this in.";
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
    <Panel flush title={title} action={<div className="flex gap-1.5">{headerAction}<Button variant="soft" onClick={() => open("new")}>Add {noun}</Button></div>}>
      {rows.length === 0 ? <EmptyState title="Nothing here for this year yet" body={empty} action={<Button variant="ink" onClick={() => open("new")}>Add {noun}</Button>} /> : (
        <ul className="divide-y divide-border">
          {rows.map((r) => {
            const l = line(r);
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-5 md:px-7">
                {table === "tax_reminders" && <Checkbox className={tickCls} checked={l.done} disabled={togglePaid.isPending} aria-label={`${l.title} paid`} onCheckedChange={() => togglePaid.mutate(r as Reminder)} />}
                <div className="min-w-0 flex-1 basis-40"><p className={cn("break-words text-lg font-medium", l.done && "text-foreground/70 line-through")}>{l.title}</p><p className="mt-0.5 text-base text-foreground/70">{l.detail.filter(Boolean).join(" · ")}</p></div>
                <p className="text-lg font-medium tabular-nums">{l.value}</p>
                <div className="flex w-full items-center justify-end sm:w-auto">
                  {receiptOf(r) && <SeePhoto path={receiptOf(r)!.receipt_path!} name={l.title} />}
                  <Button variant="soft" aria-label={`Change ${l.title}`} onClick={() => open(r)}>Change</Button>
                  <Button variant="danger" aria-label={`Delete ${l.title}`} disabled={remove.isPending} onClick={async () => { if (await confirm({ title: `Delete ${l.title}?`, body: "invoice_id" in r && r.invoice_id ? "It comes out of your tax records. The invoice itself isn't changed." : "You can't get it back.", confirm: "Yes, delete it" })) remove.mutate(r); }}>Delete</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <FormDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? `Add ${noun}` : "Change this"} description="This goes in your tax records.">
        <form onSubmit={submit} noValidate className="mt-2 grid gap-4 sm:grid-cols-2">
          {fields.map((f, n) => (
            <Field key={f.key} label={f.label} optional={!f.required && f.type !== "choice"} error={errors[f.key]} className={f.wide ? "sm:col-span-2" : undefined}>
              {(p) => f.type === "choice" ? <Choice {...p} value={form[f.key]} onChange={(v) => setForm({ ...form, [f.key]: v })} options={f.options!} />
                : <input {...p} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} step={f.type === "number" ? "0.01" : undefined} maxLength={300} autoFocus={n === 0} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className={inputCls} />}
            </Field>
          ))}
          {photos && <div className="sm:col-span-2"><ReceiptField saved={editing && editing !== "new" ? receiptOf(editing) : null} picked={photo} onPick={setPhoto} label="Photo of the receipt" /></div>}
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
  }, { success: "W-2 saved", onSuccess: () => { setOpen(false); setEmployer(""); setNotes(""); setFile(null); } });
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
    <Panel flush title={`W-2 forms for ${year}`} action={<Button variant="soft" onClick={() => setOpen(true)}>Add a W-2</Button>}>
      {rows.length === 0 ? <EmptyState title="No W-2 forms yet" body="Add a photo or file of your W-2 and it is ready for your accountant." action={<Button variant="ink" onClick={() => setOpen(true)}>Add a W-2</Button>} /> : (
        <ul className="divide-y divide-border">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-5 md:px-7">
            <div className="min-w-0 flex-1 basis-48"><p className="text-lg font-medium">{r.employer}</p><p className="truncate text-base text-foreground/70">{[r.file_name, r.notes].filter(Boolean).join(" · ")}</p></div>
            <Button variant="quiet" onClick={() => download(r)}>Open</Button>
            <Button variant="danger" onClick={async () => { if (await confirm({ title: `Delete the ${r.employer} W-2?`, body: "You and your accountant won't have this file any more.", confirm: "Yes, delete it" })) remove.mutate(r); }}>Delete</Button>
          </li>))}</ul>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="Add a W-2" description={`This will be saved under ${year}. For another year, change the year at the top of the page first.`}>
        <form noValidate className="mt-2 grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const next: Record<string, string> = {};
          if (!employer.trim()) next.employer = "Please type the name of the job.";
          if (!file) next.file = "Please pick a photo or file.";
          else if (file.size > 15 * 1024 * 1024) next.file = "That file is too big. Try a photo instead.";
          setErrors(next);
          if (!Object.keys(next).length) upload.mutate();
        }}>
          <Field label="Which job is it from?" error={errors.employer}>{(p) => <input {...p} value={employer} maxLength={120} onChange={(e) => setEmployer(e.target.value)} className={inputCls} autoFocus />}</Field>
          <Field label="Photo or file" error={errors.file} hint="Pick a photo or PDF from your phone or computer.">{(p) => <input {...p} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={cn(inputCls, "h-auto py-2.5 file:mr-3 file:rounded-sm file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-base")} />}</Field>
          <Field label="Notes" optional>{(p) => <input {...p} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} className={inputCls} />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={upload.isPending}>{upload.isPending ? "Saving…" : "Save"}</Button></div>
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
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="pb-2 text-base text-foreground/70">{d}</span>)}
          {cells.map((d, n) => d === null ? <span key={n} /> : (
            <button key={d} type="button" aria-pressed={selected === d} aria-label={`${formatDate(d)}, ${byDate.get(d)?.length ?? 0} items`} onClick={() => setSelected(selected === d ? null : d)}
              className={cn("flex h-12 flex-col items-center justify-center rounded-md text-base tabular-nums sm:h-16", selected === d ? "bg-foreground text-background" : "hover:bg-secondary", d === today && selected !== d && "font-semibold text-brand-ink")}>
              {Number(d.slice(8))}<span aria-hidden className={cn("mt-1 h-1.5 w-1.5 rounded-full", byDate.has(d) ? "bg-brand" : "bg-transparent")} />
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={selected ? formatDate(selected) : formatMonth(month)}>
        {listed.length === 0 ? <p className="text-base text-foreground/70">Nothing on these dates.</p> : (
          <ul className="space-y-4">{listed.map((e, n) => (
            <li key={n} className="text-base"><p className="text-base text-foreground/70">{formatDate(e.date, { month: "short", day: "numeric" })} · {e.kind}</p><p className="flex justify-between gap-3 font-medium">{e.to ? <Link to={e.to} className="min-w-0 truncate underline-offset-4 hover:underline">{e.label}</Link> : <span className="min-w-0 truncate">{e.label}</span>}<span className="tabular-nums">{formatMoney(e.amount)}</span></p></li>
          ))}</ul>
        )}
      </Panel>
    </div>
  );
}
