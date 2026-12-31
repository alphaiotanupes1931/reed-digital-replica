import { FormEvent, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Budget, must, useAccount, useBudget, useSave, useSettle } from "@/hooks/use-home-office";
import {
  addMonths, amountInMonth, appliesToMonth, BudgetEntry, daysInMonth, dueInMonth, dueSoon, EntryKind, EntryPayment, formatDate, formatMoney, formatMonth, kindOf, monthSummary, paymentFor, Side, sumMoney, todayISO, toISODate, totalsBy, yearRows,
} from "@/lib/home-office";
import { areaCls, Choice, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, More, PageHeader, Panel, Pick, Segmented, Stat, Stepper, tickCls, useConfirm } from "@/components/home-office/ui";
import ReceiptField, { Picked, saveWithReceipt, SeePhoto } from "@/components/home-office/ReceiptField";
import DueSoon from "@/components/home-office/DueSoon";
import { deliverFile, makeSpreadsheet, removeFiles } from "@/lib/files";
import { reportPdf } from "@/lib/pdf";
import { useLegacySettings } from "@/components/home-office/MonthlyGoal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const TRACKER: Record<Side, { title: string; description: string; kinds: [EntryKind, EntryKind]; moneyIn: string; moneyOut: string }> = {
  personal: { title: "Personal Bill Tracker", description: "Your own money: what comes in and the bills you pay at home.", kinds: ["income", "bill"], moneyIn: "Money coming in", moneyOut: "Bills" },
  business: { title: "Business Bill Tracker", description: "Business money: what clients pay you and what the business spends.", kinds: ["income", "expense"], moneyIn: "Money from clients", moneyOut: "Business expenses" },
};
const CATEGORIES: Record<Side, Record<"in" | "out", string[]>> = {
  personal: {
    in: ["Salary", "Freelance", "Investments", "Other"],
    out: ["Housing", "Utilities", "Transportation", "Insurance", "Food", "Personal care", "Debt", "Subscriptions", "Health", "Other"],
  },
  business: {
    in: ["Client work", "Freelance", "Other"],
    out: ["Materials", "Software", "Equipment", "Marketing", "Contractors", "Office", "Travel", "Fees", "Other"],
  },
};
/** A bill starts as "Other", so one nobody sorted is never counted under the wrong name. */
const startKind = (side: Side, moneyIn: boolean) => (moneyIn ? CATEGORIES[side].in[0] : "Other");
const LABELS: Record<EntryKind, { one: string; add: string; paid: string; when: string }> = {
  income: { one: "Income", add: "Add income", paid: "Paid to me", when: "Comes in" },
  bill: { one: "Bill", add: "Add a bill", paid: "Paid", when: "Due" },
  expense: { one: "Business expense", add: "Add an expense", paid: "Paid", when: "Due" },
};
const REASONS = [["makes_money", "Makes money"], ["saves_money", "Saves money"], ["saves_time", "Saves time"], ["need", "Need"]] as const;

export default function Bills({ side }: { side: Side }) {
  const t = TRACKER[side];
  const [params, setParams] = useSearchParams();
  const { userId } = useAccount();
  const budget = useBudget();
  useLegacySettings(budget.data);
  const thisMonth = todayISO().slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get("month") ?? "") ? params.get("month")! : thisMonth;
  const setMonth = (m: string) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });
  const [editor, setEditor] = useState<{ kind: EntryKind; entry?: BudgetEntry } | null>(() => {
    const add = params.get("add");
    return add === "in" || add === "out" ? { kind: kindOf(add === "in", side) } : null;
  });
  const close = () => { setEditor(null); if (params.has("add")) setMonth(month); };

  const settle = useSettle();

  const entries = useMemo(() => (budget.data?.entries ?? []).filter((e) => e.side === side), [budget.data, side]);
  const payments = budget.data?.payments ?? [];
  const sum = monthSummary(entries, payments, month);
  const busy = budget.isPending;
  const soon = month === thisMonth ? dueSoon(entries, payments) : [];
  const spent = totalsBy(entries.filter((e) => e.kind !== "income" && !e.hidden && appliesToMonth(e, month)), (e) => e.category, (e) => amountInMonth(e, payments, month));

  if (budget.isError) return <><PageHeader title={t.title} /><Panel><ErrorState error={budget.error} retry={() => budget.refetch()} /></Panel></>;
  return (
    <>
      <PageHeader title={t.title} description={t.description}
        actions={t.kinds.map((k) => <Button key={k} variant={k === "income" ? "soft" : "ink"} disabled={busy} onClick={() => setEditor({ kind: k })}>{LABELS[k].add}</Button>)} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Stepper unit="month" label={formatMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />
        {month !== thisMonth && <Button variant="soft" onClick={() => setMonth(thisMonth)}>Back to this month</Button>}
      </div>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat label={t.moneyIn} value={busy ? "…" : formatMoney(sum.income)} />
        <Stat label={t.moneyOut} value={busy ? "…" : formatMoney(sum.spending)} detail={!busy && sum.toPay > 0 && `${formatMoney(sum.toPay)} left to pay`} />
        <Stat label={sum.balance >= 0 ? "Left over" : "Short by"} value={busy ? "…" : formatMoney(Math.abs(sum.balance))} tone={busy ? undefined : sum.balance >= 0 ? "good" : "bad"} />
      </div>

      <div className="grid gap-8">
        {soon.length > 0 && <DueSoon items={soon} />}
        {t.kinds.map((kind) => {
          const rows = entries.filter((e) => e.kind === kind && appliesToMonth(e, month))
            .sort((a, b) => Number(a.hidden) - Number(b.hidden) || (dueInMonth(a, month) ?? "9").localeCompare(dueInMonth(b, month) ?? "9") || a.name.localeCompare(b.name));
          const l = LABELS[kind];
          return (
            <Panel key={kind} flush title={kind === "income" ? t.moneyIn : t.moneyOut}>
              {busy ? <ListSkeleton rows={3} /> : rows.length === 0 ? <EmptyState title="Nothing here yet" body={`Press “${l.add}” to put in your first one.`} action={<Button variant="soft" onClick={() => setEditor({ kind })}>{l.add}</Button>} /> : (
                <ul className="divide-y divide-border">
                  {rows.map((e) => {
                    const paid = !!paymentFor(e, payments, month);
                    const due = dueInMonth(e, month);
                    const late = !paid && kind !== "income" && !e.hidden && !!due && due < todayISO();
                    const bill = budget.data!.bills.get(e.id);
                    const reasons = bill ? [...REASONS.filter(([key]) => bill[key]).map(([, label]) => label), bill.other_reason].filter(Boolean) : [];
                    return (
                      <li key={e.id} className={cn("px-5 py-5 md:px-7", e.hidden && "bg-muted")}>
                        <div className="flex items-start justify-between gap-4">
                          <p className="min-w-0 break-words text-lg font-medium">{e.name}</p>
                          <p className="shrink-0 text-lg font-medium tabular-nums">{formatMoney(amountInMonth(e, payments, month))}</p>
                        </div>
                        <p className="mt-1 text-base text-foreground/70">
                          {e.hidden ? "Not counted in your totals" : [due && `${l.when} ${formatDate(due, { month: "long", day: "numeric" })}`, e.category].filter(Boolean).join(" · ")}
                          {late && <span className="font-medium text-destructive"> · Late</span>}
                        </p>
                        {reasons.length > 0 && <p className="mt-1 break-words text-base text-foreground/70">Why: {reasons.join(", ")}</p>}
                        {e.notes && <p className="mt-1 whitespace-pre-wrap break-words text-base text-foreground/70">{e.notes}</p>}
                        <div className="mt-3 flex items-center justify-between gap-4">
                          {e.hidden ? <span /> : (
                            <label className={cn("flex min-h-12 items-center gap-3 text-base", paid && "font-medium text-success")}>
                              <Checkbox className={tickCls} checked={paid} disabled={settle.isPending} aria-label={`${e.name}: ${l.paid} for ${formatMonth(month)}`} onCheckedChange={(v) => settle.mutate({ entry: e, month, paid: v === true })} />
                              {l.paid}
                            </label>
                          )}
                          <span className="flex items-center gap-1">{e.receipt_path && <SeePhoto path={e.receipt_path} name={e.name} />}<Button variant="soft" onClick={() => setEditor({ kind: e.kind, entry: e })} aria-label={`Change ${e.name}`}>Change</Button></span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          );
        })}
        {spent.length > 1 && (
          <Panel title="Where the money goes" description={`Everything going out in ${formatMonth(month)}, added up by kind.`}>
            <dl className="divide-y divide-border">{spent.map((c) => <div key={c.label} className="flex justify-between gap-4 py-3 text-lg"><dt>{c.label}</dt><dd className="font-medium tabular-nums">{formatMoney(c.total)}</dd></div>)}</dl>
          </Panel>
        )}
        {entries.length > 0 && <YearList side={side} entries={entries} payments={payments} year={month.slice(0, 4)} />}
      </div>

      {editor && budget.data && <EntryDialog key={editor.entry?.id ?? "new"} {...editor} side={side} month={month} budget={budget.data} onClose={close} />}
    </>
  );
}

/** One year of this tracker, to keep, print or hand to an accountant. */
function YearList({ side, entries, payments, year }: { side: Side; entries: BudgetEntry[]; payments: EntryPayment[]; year: string }) {
  const { profile, displayName } = useAccount();
  const title = `${TRACKER[side].title} ${year}`;
  const rows = () => yearRows(entries, payments, year).map((r) => ({ ...r, type: LABELS[r.entry.kind].one, day: r.due ?? `${r.month}-01` }));
  const save = useSave(async (kind: "sheet" | "pdf") => {
    const list = rows();
    if (kind === "sheet") {
      return deliverFile(await makeSpreadsheet([{ name: String(year), head: ["Month", "Date", "In or out", "Name", "Kind", "Amount", "Paid"], rows: list.map((r) => [formatMonth(r.month), r.due ?? "", r.type, r.entry.name, r.entry.category, r.amount, r.paid ? "Yes" : "No"]) }]), `${title}.xlsx`);
    }
    const sum = (money: boolean) => formatMoney(sumMoney(list.filter((r) => (r.entry.kind === "income") === money).map((r) => r.amount)));
    return deliverFile(await reportPdf({
      title, subtitle: side === "business" ? profile?.business_name || displayName : displayName, facts: [[TRACKER[side].moneyIn, sum(true)], [TRACKER[side].moneyOut, sum(false)]],
      tables: [
        { title: "Money out, by kind", head: ["Kind", "Amount"], rows: totalsBy(list.filter((r) => r.entry.kind !== "income"), (r) => r.entry.category, (r) => r.amount).map((c) => [c.label, formatMoney(c.total)]), empty: "Nothing yet." },
        { title: "Everything", head: ["Date", "In or out", "Name", "Kind", "Paid", "Amount"], rows: list.map((r) => [formatDate(r.day), r.type, r.entry.name, r.entry.category, r.paid ? "Yes" : "No", formatMoney(r.amount)]), empty: "Nothing yet." },
      ],
    }), `${title}.pdf`);
  });
  return (
    <Panel title={`Keep a copy of ${year}`} description="Every month so far, in one list you can print or give to your accountant.">
      <div className="flex flex-wrap gap-3">
        <Button variant="soft" disabled={save.isPending} onClick={() => save.mutate("pdf")}>Download to print (PDF)</Button>
        <Button variant="soft" disabled={save.isPending} onClick={() => save.mutate("sheet")}>Download for Excel</Button>
      </div>
    </Panel>
  );
}

function EntryDialog({ kind: initialKind, entry, side: initialSide, month, budget, onClose }: { kind: EntryKind; entry?: BudgetEntry; side: Side; month: string; budget: Budget; onClose: () => void }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [moneyIn, setMoneyIn] = useState(initialKind === "income");
  const [side, setSide] = useState(initialSide);
  const kind = kindOf(moneyIn, side);
  const categories = CATEGORIES[side][moneyIn ? "in" : "out"];
  const bill = entry && budget.bills.get(entry.id);
  // Only bills carry reasons; earlier business expenses are stored without them.
  const hasReasons = entry ? !!bill : kind === "bill";
  const [form, setForm] = useState({
    name: entry?.name ?? "", amount: entry ? String(amountInMonth(entry, budget.payments, month)) : "", category: entry?.category || startKind(initialSide, initialKind === "income"), notes: entry?.notes ?? "",
    recurring: entry?.recurring ?? true, date: entry?.due_date ?? (month === todayISO().slice(0, 7) ? todayISO() : `${month}-01`),
    day: entry?.due_date && entry.recurring ? String(Number(entry.due_date.slice(8, 10))) : "",
    first: (entry?.due_date ?? (entry ? toISODate(new Date(entry.created_at)) : month)).slice(0, 7), last: entry?.ends_on?.slice(0, 7) ?? "",
    hidden: entry?.hidden ?? false,
  });
  const [reasons, setReasons] = useState({ makes_money: !!bill?.makes_money, saves_money: !!bill?.saves_money, saves_time: !!bill?.saves_time, need: !!bill?.need });
  const [other, setOther] = useState<string | null>(bill?.other_reason ?? null);
  const [photo, setPhoto] = useState<Picked>();
  const [attempted, setAttempted] = useState(false);
  const bind = (k: "name" | "amount" | "notes" | "date" | "day" | "first" | "last") => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })) });

  const save = useSave(async () => {
    const day = Number(form.day);
    // Without a due day the entry starts in the month it was added, so an earlier or later start needs a date.
    const createdMonth = entry ? toISODate(new Date(entry.created_at)).slice(0, 7) : todayISO().slice(0, 7);
    const due_date = !form.recurring ? form.date : day ? `${form.first}-${String(Math.min(day, daysInMonth(form.first))).padStart(2, "0")}` : form.first === createdMonth ? null : `${form.first}-01`;
    const price = Number(form.amount);
    const saved = entry?.receipt_path ? { receipt_path: entry.receipt_path, receipt_name: entry.receipt_name ?? null } : null;
    await saveWithReceipt(userId, saved, photo, async (receipt) => {
      const common = {
        ...receipt, side, hidden: form.hidden, price, notes: form.notes.trim() || null, due_date, recurring: form.recurring,
        ends_on: form.recurring && form.last ? `${form.last}-${daysInMonth(form.last)}` : null,
      };
      if (entry ? entry.table === "monthly_bills" : kind === "bill") {
        const values = { ...common, company_name: form.name.trim(), category: form.category, ...reasons, other_reason: other?.trim() || null };
        if (entry) await must(supabase.from("monthly_bills").update(values).eq("id", entry.id).eq("owner_user_id", userId).select("id").single());
        else await must(supabase.from("monthly_bills").insert({ ...values, owner_user_id: userId }));
      } else {
        const category = entry ? budget.incomeKind.get(entry.id)! : kind === "expense" ? "business_expense" : form.category === "Salary" ? "w2" : "extra";
        const values = { ...common, source: form.name.trim(), item_category: form.category, category };
        if (entry) await must(supabase.from("extra_income").update(values).eq("id", entry.id).eq("owner_user_id", userId).select("id").single());
        else await must(supabase.from("extra_income").insert({ ...values, owner_user_id: userId }));
      }
    });
    const payment = entry && paymentFor(entry, budget.payments, month);
    if (payment && payment.amount !== price) await must(supabase.from("entry_payments").update({ amount: price }).eq("id", payment.id).eq("owner_user_id", userId).select("id").single());
  }, { success: !entry ? "Saved" : side !== initialSide ? `Moved to ${TRACKER[side].title}` : "Changes saved", onSuccess: onClose });
  const remove = useSave(async () => {
    await must(supabase.from(entry!.table).delete().eq("id", entry!.id).eq("owner_user_id", userId).select("id").single());
    await removeFiles([entry!.receipt_path]).catch((e) => console.warn("Photo not removed:", e.message));
  }, { success: "Deleted", onSuccess: onClose });

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Please type a name.";
    if (form.amount === "" || !(Number(form.amount) >= 0)) next.amount = "Please type an amount.";
    if (hasReasons && other !== null && !other.trim()) next.other = "Please type your reason, or press Other again to turn it off.";
    if (!form.recurring && !form.date) next.date = "Please choose a date.";
    if (form.recurring && form.day && !(Number.isInteger(Number(form.day)) && Number(form.day) >= 1 && Number(form.day) <= 31)) next.day = "Use a day from 1 to 31.";
    if (form.recurring && !/^\d{4}-\d{2}$/.test(form.first)) next.first = "Please choose a month.";
    if (form.recurring && form.last && form.last < form.first) next.last = "This can't be before the first month.";
    return next;
  };
  const errors = attempted ? validate() : {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!Object.keys(validate()).length) save.mutate();
  };
  // The new list and a category from it change together, so the box never holds a choice it can't show.
  const pick = (nextIn: boolean, nextSide: Side) => {
    const list = CATEGORIES[nextSide][nextIn ? "in" : "out"];
    setMoneyIn(nextIn);
    setSide(nextSide);
    setForm((f) => ({ ...f, category: list.includes(f.category) || entry ? f.category : startKind(nextSide, nextIn) }));
  };
  const options = categories.includes(form.category) ? categories : [form.category, ...categories];
  const l = LABELS[kind];
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={entry ? `Change ${entry.name}` : l.add} description={kind === "income" ? "Money coming in." : kind === "bill" ? "A bill you pay for yourself or your home." : "Something the business pays for."}>
      <form onSubmit={submit} noValidate className="mt-2 grid gap-5 sm:grid-cols-2">
        {!entry && <div className="sm:col-span-2"><Segmented label="Type" value={moneyIn ? "in" : "out"} onChange={(v) => pick(v === "in", side)} options={[{ value: "in", label: LABELS.income.one }, { value: "out", label: LABELS[kindOf(false, side)].one }]} /></div>}
        <Field label={kind === "income" ? "Who pays you?" : "Who do you pay?"} error={errors.name} className="sm:col-span-2">{(p) => <input {...p} {...bind("name")} maxLength={120} className={inputCls} autoFocus={!entry} />}</Field>
        <Field label="How much?" error={errors.amount}>{(p) => <input {...p} {...bind("amount")} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" className={inputCls} />}</Field>
        <Field label="What kind?">{(p) => <Choice {...p} value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))} options={options} />}</Field>
        <div className="sm:col-span-2"><Segmented label="How often" value={form.recurring ? "monthly" : "once"} onChange={(v) => setForm((f) => ({ ...f, recurring: v === "monthly" }))} options={[{ value: "monthly", label: "Every month" }, { value: "once", label: "Just once" }]} /></div>
        {form.recurring
          ? <Field label={kind === "income" ? "What day of the month does it come in?" : "What day of the month is it due?"} optional error={errors.day} className="sm:col-span-2">{(p) => <input {...p} {...bind("day")} type="number" inputMode="numeric" min="1" max="31" placeholder="1 to 31" className={inputCls} />}</Field>
          : <Field label={kind === "income" ? "What day does it come in?" : "What day is it due?"} error={errors.date} className="sm:col-span-2">{(p) => <input {...p} {...bind("date")} type="date" className={inputCls} />}</Field>}
        <div className="sm:col-span-2"><ReceiptField saved={entry?.receipt_path ? { receipt_path: entry.receipt_path, receipt_name: entry.receipt_name ?? null } : null} picked={photo} onPick={setPhoto} /></div>
        {hasReasons && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-base font-medium">Why do you have this? <span className="font-normal text-foreground/70">Pick any that fit.</span></legend>
            <div className="flex flex-wrap gap-2">
              {REASONS.map(([key, label]) => <Pick key={key} on={reasons[key]} onClick={() => setReasons((r) => ({ ...r, [key]: !r[key] }))}>{label}</Pick>)}
              <Pick on={other !== null} onClick={() => setOther((v) => (v === null ? "" : null))}>Other</Pick>
            </div>
            {other !== null && <Field label="Type your own reason" error={errors.other} className="mt-4">{(p) => <input {...p} value={other} maxLength={80} autoFocus={!bill?.other_reason} onChange={(e) => setOther(e.target.value)} className={inputCls} />}</Field>}
          </fieldset>
        )}
        <More className="sm:col-span-2" force={!!(errors.first || errors.last)}>
          <div className="grid gap-5 sm:grid-cols-2">
            {entry && <div className="sm:col-span-2"><p className="mb-2 text-base font-medium">Which tracker is this for?</p><Segmented label="Which tracker" value={side} onChange={(v) => pick(moneyIn, v)} options={[{ value: "personal", label: "Personal" }, { value: "business", label: "Business" }]} /></div>}
            {form.recurring && (
              <>
                <Field label="First month" error={errors.first}>{(p) => <input {...p} {...bind("first")} type="month" placeholder="YYYY-MM" className={inputCls} />}</Field>
                <Field label="Last month" optional error={errors.last}>{(p) => <input {...p} {...bind("last")} type="month" placeholder="YYYY-MM" className={inputCls} />}</Field>
              </>
            )}
            <Field label="Notes" optional className="sm:col-span-2">{(p) => <textarea {...p} {...bind("notes")} rows={2} maxLength={1000} className={areaCls} />}</Field>
            <label className="flex min-h-12 items-center gap-3 text-base sm:col-span-2"><Checkbox className={tickCls} checked={form.hidden} onCheckedChange={(v) => setForm((f) => ({ ...f, hidden: v === true }))} />Don't count this in my totals</label>
          </div>
        </More>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
          {entry && <Button type="button" variant="danger" className="mr-auto" disabled={remove.isPending} onClick={async () => {
            if (await confirm({ title: `Delete ${entry.name}?`, body: entry.recurring ? "This takes it out of every month, even past ones. To stop it from now on, choose a last month under “More choices” instead." : "You can't get it back.", confirm: "Yes, delete it" })) remove.mutate();
          }}>Delete</Button>}
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
