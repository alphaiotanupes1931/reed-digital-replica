import { FormEvent, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Bill, Budget, must, useAccount, useBudget, useSave } from "@/hooks/use-home-office";
import {
  addMonths, amountInMonth, appliesToMonth, BudgetEntry, daysInMonth, dueInMonth, EntryKind, formatDate, formatMoney, formatMonth, monthSummary, paymentFor, todayISO, toISODate,
} from "@/lib/home-office";
import { areaCls, Choice, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, Stepper, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const CATEGORIES: Record<EntryKind, string[]> = {
  income: ["Salary", "Client work", "Freelance", "Investments", "Other"],
  bill: ["Housing", "Utilities", "Transportation", "Insurance", "Food", "Personal care", "Debt", "Subscriptions", "Health", "Other"],
  expense: ["Software", "Equipment", "Marketing", "Contractors", "Office", "Travel", "Fees", "Other"],
};
const SECTIONS: { kind: EntryKind; title: string; add: string; empty: string; settled: string; unsettled: string }[] = [
  { kind: "income", title: "Income", add: "Add income", empty: "Add your salary and any other money coming in.", settled: "Received", unsettled: "Expected" },
  { kind: "bill", title: "Bills", add: "Add bill", empty: "Add the bills you pay so nothing sneaks up on you.", settled: "Paid", unsettled: "Unpaid" },
  { kind: "expense", title: "Business expenses", add: "Add expense", empty: "Business costs are subtracted from your income.", settled: "Paid", unsettled: "Unpaid" },
];
const CHECKS = [["makes_money", "Makes money"], ["saves_money", "Saves money"], ["saves_time", "Saves time"], ["need", "Need"]] as const;

/** Hidden entries and the goal used to live only in one browser; move them to the account once. */
function useLegacySettings(budget?: Budget) {
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  useEffect(() => {
    if (!budget) return;
    const read = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
    const known = new Set(budget.entries.map((e) => e.id));
    const keys = ["bills_hidden_extra", "bills_hidden_exp"];
    const ids = keys.flatMap(read).filter((id) => known.has(id));
    const goal = Number(localStorage.getItem("rdg-retainer-goal"));
    (async () => {
      if (ids.length) {
        await must(supabase.from("extra_income").update({ hidden: true }).in("id", ids).eq("owner_user_id", userId));
        keys.forEach((k) => localStorage.removeItem(k));
      }
      if (goal > 0 && profile && profile.monthly_income_goal == null) {
        await must(supabase.from("profiles").update({ monthly_income_goal: goal }).eq("user_id", userId));
        localStorage.removeItem("rdg-retainer-goal");
        await qc.invalidateQueries({ queryKey: ["account"] });
      }
      if (ids.length) await qc.invalidateQueries({ queryKey: ["ho"] });
    })().catch((e) => console.warn("Saved view settings will be moved next time:", e.message));
    // Runs when the entries first arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!budget]);
}

export default function Bills() {
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  const budget = useBudget();
  useLegacySettings(budget.data);
  const thisMonth = todayISO().slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get("month") ?? "") ? params.get("month")! : thisMonth;
  const setMonth = (m: string) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });
  const [editor, setEditor] = useState<{ kind: EntryKind; entry?: BudgetEntry } | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState("");

  const table = (k: EntryKind) => (k === "bill" ? "monthly_bills" : "extra_income");
  const settle = useSave(async ({ entry, paid }: { entry: BudgetEntry; paid: boolean }) => {
    const existing = paymentFor(entry, budget.data!.payments, month);
    if (!paid && existing) await must(supabase.from("entry_payments").delete().eq("id", existing.id).eq("owner_user_id", userId).select("id").single());
    if (paid && !existing) {
      await must(supabase.from("entry_payments").insert({ owner_user_id: userId, month: `${month}-01`, amount: entry.amount, ...(entry.kind === "bill" ? { bill_id: entry.id } : { income_id: entry.id }) }));
    }
  });
  const patchBill = useSave(({ id, patch }: { id: string; patch: Partial<Bill> }) => must(supabase.from("monthly_bills").update(patch).eq("id", id).eq("owner_user_id", userId).select("id").single()));
  const hide = useSave((e: BudgetEntry) => must(supabase.from(table(e.kind)).update({ hidden: !e.hidden }).eq("id", e.id).eq("owner_user_id", userId).select("id").single()), { success: (e) => (e.hidden ? `${e.name} counts again` : `${e.name} left out of totals`) });
  const remove = useSave((e: BudgetEntry) => must(supabase.from(table(e.kind)).delete().eq("id", e.id).eq("owner_user_id", userId).select("id").single()), { success: "Deleted" });
  const saveGoal = useSave((goal: number | null) => must(supabase.from("profiles").update({ monthly_income_goal: goal }).eq("user_id", userId).select("user_id").single()), {
    success: "Goal saved", onSuccess: () => { setGoalOpen(false); qc.invalidateQueries({ queryKey: ["account"] }); },
  });

  const entries = useMemo(() => budget.data?.entries ?? [], [budget.data]);
  const payments = budget.data?.payments ?? [];
  const sum = monthSummary(entries, payments, month);
  const goal = Number(profile?.monthly_income_goal ?? 0);
  const net = sum.income - sum.expenses;
  const progress = goal > 0 ? Math.max(0, Math.min(100, (net / goal) * 100)) : 0;
  const busy = budget.isPending;

  if (budget.isError) return <><PageHeader title="Bill Tracker" /><Panel><ErrorState error={budget.error} retry={() => budget.refetch()} /></Panel></>;
  return (
    <>
      <PageHeader title="Bill Tracker" description="What comes in, what goes out and what's left each month."
        actions={<><Button variant="soft" onClick={() => setEditor({ kind: "income" })}>Add income</Button><Button variant="ink" onClick={() => setEditor({ kind: "bill" })}>Add bill</Button></>} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Stepper unit="month" label={formatMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />
        {month !== thisMonth && <Button variant="quiet" onClick={() => setMonth(thisMonth)}>Back to this month</Button>}
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Income" value={busy ? "…" : formatMoney(sum.income)} detail={!busy && (sum.toReceive > 0 ? `${formatMoney(sum.toReceive)} still expected` : sum.income ? "All received" : "Nothing added yet")} />
        <Stat label="Bills and expenses" value={busy ? "…" : formatMoney(sum.spending)} detail={!busy && (sum.toPay > 0 ? `${formatMoney(sum.toPay)} still to pay` : sum.spending ? "All paid" : "Nothing added yet")} />
        <Stat label={sum.balance >= 0 ? "Left over" : "Short by"} value={busy ? "…" : formatMoney(Math.abs(sum.balance))} tone={busy ? undefined : sum.balance >= 0 ? "good" : "bad"} detail="Income minus everything going out" />
      </div>
      <Panel className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{goal > 0 ? <><span className="font-medium tabular-nums">{formatMoney(net)}</span> of your {formatMoney(goal)} monthly goal, after business expenses</> : "Set a monthly income goal to see how close you are."}</p>
          <Button variant="quiet" className="h-8 text-[13px]" onClick={() => { setGoalDraft(goal ? String(goal) : ""); setGoalOpen(true); }}>{goal > 0 ? "Change goal" : "Set goal"}</Button>
        </div>
        {goal > 0 && <div role="progressbar" aria-label="Monthly goal" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${progress}%` }} /></div>}
      </Panel>

      <div className="grid gap-6">
        {SECTIONS.map((s) => {
          const rows = entries.filter((e) => e.kind === s.kind && appliesToMonth(e, month))
            .sort((a, b) => Number(a.hidden) - Number(b.hidden) || (dueInMonth(a, month) ?? "9").localeCompare(dueInMonth(b, month) ?? "9") || a.name.localeCompare(b.name));
          const total = s.kind === "income" ? sum.income : s.kind === "bill" ? sum.bills : sum.expenses;
          return (
            <Panel key={s.kind} flush title={<>{s.title} <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{busy ? "" : formatMoney(total)}</span></>}
              action={<Button variant="soft" className="h-8 text-[13px]" onClick={() => setEditor({ kind: s.kind })}>{s.add}</Button>}>
              {busy ? <ListSkeleton rows={3} /> : rows.length === 0 ? <EmptyState title={`No ${s.title.toLowerCase()} in ${formatMonth(month)}`} body={s.empty} action={<Button variant="ink" onClick={() => setEditor({ kind: s.kind })}>{s.add}</Button>} /> : (
                <ul className="divide-y divide-border/70">
                  {rows.map((e) => {
                    const paid = !!paymentFor(e, payments, month);
                    const due = dueInMonth(e, month);
                    const late = !paid && s.kind !== "income" && !e.hidden && !!due && due < todayISO();
                    const bill = budget.data!.bills.get(e.id);
                    return (
                      <li key={e.id} className={cn("px-5 py-4 md:px-6", e.hidden && "bg-muted/40")}>
                        <div className="flex items-start gap-3.5">
                          <Checkbox className="mt-1 h-5 w-5 rounded-md border-input data-[state=checked]:border-success data-[state=checked]:bg-success data-[state=checked]:text-background" checked={paid} disabled={settle.isPending || e.hidden}
                            aria-label={`${e.name}: ${s.settled.toLowerCase()} for ${formatMonth(month)}`} onCheckedChange={(v) => settle.mutate({ entry: e, paid: v === true })} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-4">
                              <p className={cn("min-w-0 break-words text-[15px] font-medium", e.hidden && "text-muted-foreground line-through")}>{e.name}</p>
                              <p className={cn("shrink-0 text-[15px] font-medium tabular-nums", e.hidden && "text-muted-foreground line-through")}>{formatMoney(amountInMonth(e, payments, month))}</p>
                            </div>
                            <p className="mt-0.5 text-[13px] text-muted-foreground">
                              <span className={cn(paid && "text-success", late && "text-destructive")}>{e.hidden ? "Left out of totals" : paid ? s.settled : late ? "Past due" : s.unsettled}</span>
                              {due && ` · ${s.kind === "income" ? "Expected" : "Due"} ${formatDate(due, { month: "short", day: "numeric" })}`} · {e.category}{e.recurring ? " · Monthly" : " · One time"}
                            </p>
                            {e.notes && <p className="mt-1 whitespace-pre-wrap text-[13px] text-muted-foreground">{e.notes}</p>}
                            <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
                              {bill && CHECKS.map(([key, label]) => (
                                <button key={key} type="button" aria-pressed={bill[key]} disabled={patchBill.isPending} onClick={() => patchBill.mutate({ id: e.id, patch: { [key]: !bill[key] } })}
                                  className={cn("h-7 rounded-full border px-2.5 text-xs transition-colors", bill[key] ? "border-brand/50 bg-brand/10 font-medium text-brand-ink" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground")}>{label}</button>
                              ))}
                              <span className="ml-auto flex gap-0.5">
                                <Button variant="quiet" className="h-8 px-3 text-[13px]" onClick={() => hide.mutate(e)} aria-label={`${e.hidden ? "Show" : "Hide"} ${e.name}`}>{e.hidden ? "Show" : "Hide"}</Button>
                                <Button variant="quiet" className="h-8 px-3 text-[13px]" onClick={() => setEditor({ kind: e.kind, entry: e })} aria-label={`Edit ${e.name}`}>Edit</Button>
                                <Button variant="danger" className="h-8 px-3 text-[13px]" aria-label={`Delete ${e.name}`} onClick={async () => {
                                  if (await confirm({ title: `Delete ${e.name}?`, body: e.recurring ? "It's removed from every month, including past ones. To stop it from now on, edit it and set a last month instead." : "This can't be undone.", confirm: "Delete" })) remove.mutate(e);
                                }}>Delete</Button>
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          );
        })}
      </div>

      {editor && <EntryDialog key={`${editor.kind}-${editor.entry?.id ?? "new"}`} {...editor} month={month} budget={budget.data!} onClose={() => setEditor(null)} />}
      <FormDialog open={goalOpen} onOpenChange={setGoalOpen} title="Monthly income goal" description="What you'd like to bring in each month after business expenses.">
        <form className="mt-2 grid gap-5" onSubmit={(e) => { e.preventDefault(); saveGoal.mutate(Number(goalDraft) > 0 ? Number(goalDraft) : null); }}>
          <Field label="Goal" hint="Leave empty to remove the goal.">{(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} className={inputCls} autoFocus />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setGoalOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={saveGoal.isPending}>Save goal</Button></div>
        </form>
      </FormDialog>
    </>
  );
}

function EntryDialog({ kind: initialKind, entry, month, budget, onClose }: { kind: EntryKind; entry?: BudgetEntry; month: string; budget: Budget; onClose: () => void }) {
  const { userId } = useAccount();
  const [kind, setKind] = useState(initialKind);
  const [form, setForm] = useState({
    name: entry?.name ?? "", amount: entry ? String(amountInMonth(entry, budget.payments, month)) : "", category: entry?.category ?? CATEGORIES[initialKind][0], notes: entry?.notes ?? "",
    recurring: entry?.recurring ?? true, date: entry?.due_date ?? (month === todayISO().slice(0, 7) ? todayISO() : `${month}-01`),
    day: entry?.due_date && entry.recurring ? String(Number(entry.due_date.slice(8, 10))) : "",
    first: (entry?.due_date ?? (entry ? toISODate(new Date(entry.created_at)) : month)).slice(0, 7), last: entry?.ends_on?.slice(0, 7) ?? "",
  });
  const [attempted, setAttempted] = useState(false);
  const bind = (k: "name" | "amount" | "notes" | "date" | "day" | "first" | "last") => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })) });

  const save = useSave(async () => {
    const day = Number(form.day);
    // Without a due day the entry starts in the month it was added, so an earlier or later start needs a date.
    const createdMonth = entry ? toISODate(new Date(entry.created_at)).slice(0, 7) : todayISO().slice(0, 7);
    const due_date = !form.recurring ? form.date : day ? `${form.first}-${String(Math.min(day, daysInMonth(form.first))).padStart(2, "0")}` : form.first === createdMonth ? null : `${form.first}-01`;
    const common = {
      price: Number(form.amount), notes: form.notes.trim() || null, due_date, recurring: form.recurring,
      ends_on: form.recurring && form.last ? `${form.last}-${daysInMonth(form.last)}` : null,
    };
    if (kind === "bill") {
      const values = { ...common, company_name: form.name.trim(), category: form.category };
      if (entry) await must(supabase.from("monthly_bills").update(values).eq("id", entry.id).eq("owner_user_id", userId).select("id").single());
      else await must(supabase.from("monthly_bills").insert({ ...values, owner_user_id: userId }));
    } else {
      const category = entry ? budget.incomeKind.get(entry.id)! : kind === "expense" ? "business_expense" : form.category === "Salary" ? "w2" : "extra";
      const values = { ...common, source: form.name.trim(), item_category: form.category, category };
      if (entry) await must(supabase.from("extra_income").update(values).eq("id", entry.id).eq("owner_user_id", userId).select("id").single());
      else await must(supabase.from("extra_income").insert({ ...values, owner_user_id: userId }));
    }
    const payment = entry && paymentFor(entry, budget.payments, month);
    if (payment && payment.amount !== common.price) await must(supabase.from("entry_payments").update({ amount: common.price }).eq("id", payment.id).eq("owner_user_id", userId).select("id").single());
  }, { success: entry ? "Changes saved" : "Added", onSuccess: onClose });

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Give it a name.";
    if (form.amount === "" || !(Number(form.amount) >= 0)) next.amount = "Enter an amount.";
    if (!form.recurring && !form.date) next.date = "Choose a date.";
    if (form.recurring && form.day && !(Number.isInteger(Number(form.day)) && Number(form.day) >= 1 && Number(form.day) <= 31)) next.day = "Use a day from 1 to 31.";
    if (form.recurring && !/^\d{4}-\d{2}$/.test(form.first)) next.first = "Choose a month.";
    if (form.recurring && form.last && form.last < form.first) next.last = "Can't be before the first month.";
    return next;
  };
  const errors = attempted ? validate() : {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!Object.keys(validate()).length) save.mutate();
  };
  const noun = kind === "income" ? "income" : kind === "bill" ? "bill" : "business expense";
  const options = CATEGORIES[kind].includes(form.category) ? CATEGORIES[kind] : [form.category, ...CATEGORIES[kind]];
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={entry ? `Edit ${entry.name}` : `Add ${noun}`} description={kind === "income" ? "Money coming in." : kind === "bill" ? "Something you pay regularly or once." : "A cost of running your business."}>
      <form onSubmit={submit} noValidate className="mt-2 grid gap-4 sm:grid-cols-2">
        {!entry && <div className="sm:col-span-2"><Segmented label="Type" value={kind} onChange={(k) => { setKind(k); setForm((f) => ({ ...f, category: CATEGORIES[k][0] })); }} options={[{ value: "income", label: "Income" }, { value: "bill", label: "Bill" }, { value: "expense", label: "Business expense" }]} /></div>}
        <Field label="Name" error={errors.name} className="sm:col-span-2">{(p) => <input {...p} {...bind("name")} maxLength={120} placeholder={kind === "income" ? "Employer or source" : "Who you pay"} className={inputCls} autoFocus />}</Field>
        <Field label="Amount" error={errors.amount}>{(p) => <input {...p} {...bind("amount")} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" className={inputCls} />}</Field>
        <Field label="Category">{(p) => <Choice {...p} value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))} options={options} />}</Field>
        <div className="sm:col-span-2"><Segmented label="How often" value={form.recurring ? "monthly" : "once"} onChange={(v) => setForm((f) => ({ ...f, recurring: v === "monthly" }))} options={[{ value: "monthly", label: "Every month" }, { value: "once", label: "One time" }]} /></div>
        {form.recurring ? (
          <>
            <Field label={kind === "income" ? "Day expected" : "Day due"} optional error={errors.day} className="sm:col-span-2">{(p) => <input {...p} {...bind("day")} type="number" inputMode="numeric" min="1" max="31" placeholder="1 to 31" className={inputCls} />}</Field>
            <Field label="First month" error={errors.first}>{(p) => <input {...p} {...bind("first")} type="month" placeholder="YYYY-MM" className={inputCls} />}</Field>
            <Field label="Last month" optional error={errors.last}>{(p) => <input {...p} {...bind("last")} type="month" placeholder="YYYY-MM" className={inputCls} />}</Field>
          </>
        ) : <Field label={kind === "income" ? "Date expected" : "Due date"} error={errors.date} className="sm:col-span-2">{(p) => <input {...p} {...bind("date")} type="date" className={inputCls} />}</Field>}
        <Field label="Notes" optional className="sm:col-span-2">{(p) => <textarea {...p} {...bind("notes")} rows={2} maxLength={1000} className={areaCls} />}</Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : entry ? "Save changes" : "Add"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
