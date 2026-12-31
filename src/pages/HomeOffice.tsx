import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useBudget, useInvoices, useTasks } from "@/hooks/use-home-office";
import { billedAmount, dueInMonth, formatDate, formatMoney, formatMonth, appliesToMonth, invoiceBalance, invoiceStatus, monthSummary, paymentFor, sumMoney, todayISO } from "@/lib/home-office";
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Panel, Stat, StatusPill } from "@/components/home-office/ui";
import { roundCheck, shownDone, taskTime, useToggleTask } from "@/pages/home-office/Planner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const more = (to: string, label: string) => <Link to={to} className="text-[13px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">{label}</Link>;

export default function Dashboard() {
  const { userId, displayName } = useAccount();
  const today = todayISO();
  const month = today.slice(0, 7);
  const invoices = useInvoices();
  const budget = useBudget();
  const tasks = useTasks(today, today);
  const toggle = useToggleTask();
  const notes = useQuery({
    queryKey: ["ho", userId, "recent-notes"],
    queryFn: async () => (await must(supabase.from("daily_notes").select("id, title, content, updated_at, pinned").eq("owner_user_id", userId).order("updated_at", { ascending: false }).limit(4))) ?? [],
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const open = (invoices.data ?? []).filter((i) => invoiceBalance(i) > 0).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const overdue = open.filter((i) => invoiceStatus(i) === "overdue");
  const sum = budget.data && monthSummary(budget.data.entries, budget.data.payments, month);
  const todays = tasks.data ?? [];
  const left = todays.filter((t) => !shownDone(t, toggle)).length;
  const upcoming = (budget.data?.entries ?? [])
    .filter((e) => e.kind !== "income" && !e.hidden && e.due_date && appliesToMonth(e, month) && !paymentFor(e, budget.data!.payments, month))
    .map((e) => ({ ...e, due: dueInMonth(e, month)! })).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  const value = (q: { isPending: boolean; isError: boolean }, v: () => string) => (q.isError ? "Unavailable" : q.isPending ? "…" : v());

  return (
    <>
      <PageHeader title={`${greeting}, ${displayName.split(" ")[0]}`} description={formatDate(today, { weekday: "long", month: "long", day: "numeric" })}
        actions={<><Button variant="soft" asChild><Link to="/home-office/planner">Plan today</Link></Button><Button variant="ink" asChild><Link to="/home-office/invoices/new">New invoice</Link></Button></>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat to="/home-office/invoices" label="Outstanding invoices" value={value(invoices, () => formatMoney(sumMoney(open.map(invoiceBalance))))}
          detail={invoices.data && (open.length === 0 ? "Nothing waiting on payment" : `${open.length} open${overdue.length ? `, ${overdue.length} overdue` : ""}`)} />
        <Stat to="/home-office/bills" label={`Income in ${formatMonth(month).split(" ")[0]}`} value={value(budget, () => formatMoney(sum!.income))} detail={sum && (sum.toReceive ? `${formatMoney(sum.toReceive)} still expected` : sum.income ? "All received" : "Nothing added yet")} />
        <Stat to="/home-office/bills" label="Bills and expenses" value={value(budget, () => formatMoney(sum!.spending))} detail={sum && (sum.toPay ? `${formatMoney(sum.toPay)} still to pay` : sum.spending ? "All paid" : "Nothing added yet")} />
        <Stat to="/home-office/bills" label={sum && sum.balance < 0 ? "Short by" : "Left over"} tone={sum ? (sum.balance < 0 ? "bad" : "good") : undefined} value={value(budget, () => formatMoney(Math.abs(sum!.balance)))} detail="Income minus everything going out" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel flush title="Today" description={tasks.data ? (todays.length ? (left ? `${left} of ${todays.length} left to do` : "All done") : undefined) : undefined} action={more("/home-office/planner", "Open planner")}>
          {tasks.isError ? <ErrorState error={tasks.error} retry={() => tasks.refetch()} /> : tasks.isPending ? <ListSkeleton rows={3} /> : todays.length === 0
            ? <EmptyState title="Nothing planned today" body="Add a task or two to give the day some shape." action={<Button variant="soft" asChild><Link to="/home-office/planner">Add a task</Link></Button>} />
            : <ul className="divide-y divide-border/70">{todays.slice(0, 6).map((t) => (
                <li key={t.id} className="flex items-start gap-3.5 px-5 py-3.5 md:px-6">
                  <Checkbox className={cn(roundCheck, "mt-0.5")} checked={shownDone(t, toggle)} disabled={toggle.isPending} aria-label={`Complete ${t.title}`} onCheckedChange={(v) => toggle.mutate({ id: t.id, completed: v === true })} />
                  <span className={cn("min-w-0 flex-1 break-words text-[15px]", shownDone(t, toggle) && "text-muted-foreground line-through")}>{t.title}</span>
                  {t.task_time && <span className="text-[13px] text-muted-foreground">{taskTime(t.task_time)}</span>}
                </li>))}
                {todays.length > 6 && <li className="px-5 py-3 md:px-6">{more("/home-office/planner", `${todays.length - 6} more`)}</li>}
              </ul>}
        </Panel>
        <Panel flush title="Waiting on payment" action={more("/home-office/invoices", "All invoices")}>
          {invoices.isError ? <ErrorState error={invoices.error} retry={() => invoices.refetch()} /> : invoices.isPending ? <ListSkeleton rows={3} /> : open.length === 0
            ? <EmptyState title="Nothing outstanding" body={invoices.data.length ? "Every invoice you've sent is paid." : "Invoices you send will show here until they're paid."} action={<Button variant="soft" asChild><Link to="/home-office/invoices/new">New invoice</Link></Button>} />
            : <ul className="divide-y divide-border/70">{open.slice(0, 5).map((i) => (
                <li key={i.id}><Link to={`/home-office/invoices/${i.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-6">
                  <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{i.clients?.company_name}</span><span className="text-[13px] text-muted-foreground">Due {formatDate(i.due_date)}</span></span>
                  <span className="flex shrink-0 items-center gap-3"><StatusPill status={invoiceStatus(i)} /><span className="text-[15px] font-medium tabular-nums">{formatMoney(invoiceBalance(i) || billedAmount(i))}</span></span>
                </Link></li>))}</ul>}
        </Panel>
        <Panel flush title="Recent notes" action={more("/home-office/notes", "All notes")}>
          {notes.isError ? <ErrorState error={notes.error} retry={() => notes.refetch()} /> : notes.isPending ? <ListSkeleton rows={3} /> : notes.data.length === 0
            ? <EmptyState title="No notes yet" body="Jot something down and it's saved as you type." action={<Button variant="soft" asChild><Link to="/home-office/notes">Write a note</Link></Button>} />
            : <ul className="divide-y divide-border/70">{notes.data.map((n) => {
                const [first, ...rest] = n.content.trim().split("\n");
                return <li key={n.id}><Link to={`/home-office/notes?note=${n.id}`} className="block px-5 py-3.5 transition-colors hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-6">
                  <span className="flex justify-between gap-4"><span className="truncate text-[15px] font-medium">{n.title || first || "Untitled note"}</span><span className="shrink-0 text-[13px] text-muted-foreground">{formatDate(n.updated_at, { month: "short", day: "numeric" })}</span></span>
                  <span className="block truncate text-[13px] text-muted-foreground">{(n.title ? first : rest.join(" ").trim()) || "No other text"}</span>
                </Link></li>;
              })}</ul>}
        </Panel>
        <Panel flush title="Bills coming up" action={more("/home-office/bills", "Bill Tracker")}>
          {budget.isError ? <ErrorState error={budget.error} retry={() => budget.refetch()} /> : budget.isPending ? <ListSkeleton rows={3} /> : upcoming.length === 0
            ? <EmptyState title="No dated bills left this month" body="Give a bill a due day and it appears here until it's paid." action={<Button variant="soft" asChild><Link to="/home-office/bills">Open Bill Tracker</Link></Button>} />
            : <ul className="divide-y divide-border/70">{upcoming.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3.5 md:px-6">
                  <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{e.name}</span><span className={cn("text-[13px]", e.due < today ? "text-destructive" : "text-muted-foreground")}>{e.due < today ? "Was due" : "Due"} {formatDate(e.due, { month: "short", day: "numeric" })}</span></span>
                  <span className="text-[15px] font-medium tabular-nums">{formatMoney(e.amount)}</span>
                </li>))}</ul>}
        </Panel>
      </div>
    </>
  );
}
