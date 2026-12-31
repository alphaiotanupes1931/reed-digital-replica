import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useBudget, useInvoices, useTasks } from "@/hooks/use-home-office";
import { dueInMonth, formatDate, formatMoney, appliesToMonth, invoiceBalance, invoiceStatus, monthSummary, paymentFor, Side, sumMoney, todayISO } from "@/lib/home-office";
import { ErrorState, ListSkeleton, PageHeader, Panel, Stat, tickCls } from "@/components/home-office/ui";
import MonthlyGoal from "@/components/home-office/MonthlyGoal";
import { shownDone, taskTime, useToggleTask } from "@/pages/home-office/Planner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** The things people come here to do most, one press away. */
const ACTIONS = [
  ["Make an invoice", "/home-office/invoices/new"],
  ["Add a personal bill", "/home-office/bills?add=out"],
  ["Add a business expense", "/home-office/business?add=out"],
  ["Write a note", "/home-office/notes?start=1"],
];
const ROWS = 3;
const rowLink = "flex items-center justify-between gap-4 px-5 py-5 hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-7";

function Box({ title, to, all, query, empty, children }: { title: string; to: string; all: string; query: { isError: boolean; isPending: boolean; error: unknown; refetch: () => unknown }; empty: string | false; children: ReactNode }) {
  return (
    <Panel flush title={title}>
      {query.isError ? <ErrorState error={query.error} retry={() => query.refetch()} /> : query.isPending ? <ListSkeleton rows={ROWS} /> : empty ? <p className="px-5 py-6 text-lg text-foreground/70 md:px-7">{empty}</p> : <ul className="divide-y divide-border">{children}</ul>}
      <div className="border-t border-border px-5 py-4 md:px-7"><Button variant="soft" asChild><Link to={to}>{all}</Link></Button></div>
    </Panel>
  );
}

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
    queryFn: async () => (await must(supabase.from("daily_notes").select("id, title, content, updated_at").eq("owner_user_id", userId).order("updated_at", { ascending: false }).limit(ROWS))) ?? [],
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const open = (invoices.data ?? []).filter((i) => invoiceBalance(i) > 0).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const late = open.filter((i) => invoiceStatus(i) === "overdue").length;
  const todays = tasks.data ?? [];
  const upcoming = (budget.data?.entries ?? [])
    .filter((e) => e.kind !== "income" && !e.hidden && e.due_date && appliesToMonth(e, month) && !paymentFor(e, budget.data!.payments, month))
    .map((e) => ({ ...e, due: dueInMonth(e, month)! })).sort((a, b) => a.due.localeCompare(b.due)).slice(0, ROWS);
  const value = (q: { isPending: boolean; isError: boolean }, v: () => string) => (q.isError ? "Not available" : q.isPending ? "…" : v());
  const money = (side: Side) => {
    const sum = budget.data && monthSummary(budget.data.entries.filter((e) => e.side === side), budget.data.payments, month);
    const short = !!sum && sum.balance < 0;
    return (
      <Stat to={side === "personal" ? "/home-office/bills" : "/home-office/business"} label={`${side === "personal" ? "Personal" : "Business"} money ${short ? "short by" : "left"} this month`} tone={sum ? (short ? "bad" : "good") : undefined}
        value={value(budget, () => formatMoney(Math.abs(sum!.balance)))} detail={sum && `${formatMoney(sum.income)} in, ${formatMoney(sum.spending)} out`} />
    );
  };

  return (
    <>
      <PageHeader title={`${greeting}, ${displayName.split(" ")[0]}`} description={formatDate(today, { weekday: "long", month: "long", day: "numeric" })} />
      <nav aria-label="Things to do" className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS.map(([label, to]) => <Link key={to} to={to} className="flex min-h-16 items-center justify-center rounded-lg bg-foreground px-4 py-3 text-center text-lg font-medium text-background hover:bg-foreground/85">{label}</Link>)}
      </nav>
      <div className="mb-8 grid gap-4 lg:grid-cols-3">
        <Stat to="/home-office/invoices" label="Clients owe you" value={value(invoices, () => formatMoney(sumMoney(open.map(invoiceBalance))))}
          detail={invoices.data && (open.length === 0 ? "Nobody owes you right now" : `${open.length} unpaid ${open.length === 1 ? "invoice" : "invoices"}${late ? `, ${late} late` : ""}`)} />
        {money("personal")}
        {money("business")}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Box title="To do today" to="/home-office/planner" all="Open my planner" query={tasks} empty={todays.length === 0 && "Nothing to do today."}>
          {todays.slice(0, ROWS).map((t) => (
            <li key={t.id}>
              <label className="flex items-start gap-4 px-5 py-5 md:px-7">
                <Checkbox className={tickCls} checked={shownDone(t, toggle)} disabled={toggle.isPending} aria-label={`Done: ${t.title}`} onCheckedChange={(v) => toggle.mutate({ id: t.id, completed: v === true })} />
                <span className={cn("min-w-0 flex-1 break-words text-lg", shownDone(t, toggle) && "text-foreground/70 line-through")}>{t.title}</span>
                {t.task_time && <span className="text-base text-foreground/70">{taskTime(t.task_time)}</span>}
              </label>
            </li>
          ))}
          {todays.length > ROWS && <li className="px-5 py-4 text-base text-foreground/70 md:px-7">and {todays.length - ROWS} more</li>}
        </Box>
        <Box title="Invoices not paid yet" to="/home-office/invoices" all="See all invoices" query={invoices} empty={open.length === 0 && "Every invoice you sent is paid."}>
          {open.slice(0, ROWS).map((i) => (
            <li key={i.id}><Link to={`/home-office/invoices/${i.id}`} className={rowLink}>
              <span className="min-w-0"><span className="block truncate text-lg font-medium">{i.clients?.company_name}</span><span className={cn("text-base", invoiceStatus(i) === "overdue" ? "text-destructive" : "text-foreground/70")}>{invoiceStatus(i) === "overdue" ? "Late, was due" : "Due"} {formatDate(i.due_date, { month: "short", day: "numeric" })}</span></span>
              <span className="shrink-0 text-lg font-medium tabular-nums">{formatMoney(invoiceBalance(i))}</span>
            </Link></li>
          ))}
        </Box>
        <Box title="Bills to pay soon" to="/home-office/bills" all="See my bills" query={budget} empty={upcoming.length === 0 && "No bills are due this month."}>
          {upcoming.map((e) => (
            <li key={e.id}><Link to={e.side === "business" ? "/home-office/business" : "/home-office/bills"} className={rowLink}>
              <span className="min-w-0"><span className="block truncate text-lg font-medium">{e.name}</span><span className={cn("text-base", e.due < today ? "text-destructive" : "text-foreground/70")}>{e.due < today ? "Late, was due" : "Due"} {formatDate(e.due, { month: "short", day: "numeric" })} · {e.side === "business" ? "Business" : "Personal"}</span></span>
              <span className="shrink-0 text-lg font-medium tabular-nums">{formatMoney(e.amount)}</span>
            </Link></li>
          ))}
        </Box>
        <Box title="Latest notes" to="/home-office/notes" all="See all notes" query={notes} empty={notes.data?.length === 0 && "You have not written any notes yet."}>
          {notes.data?.map((n) => (
            <li key={n.id}><Link to={`/home-office/notes?note=${n.id}`} className={rowLink}>
              <span className="truncate text-lg font-medium">{n.title || n.content.trim().split("\n")[0] || "Note with no title"}</span>
              <span className="shrink-0 text-base text-foreground/70">{formatDate(n.updated_at, { month: "short", day: "numeric" })}</span>
            </Link></li>
          ))}
        </Box>
        {budget.data && <div className="xl:col-span-2"><MonthlyGoal budget={budget.data} /></div>}
      </div>
    </>
  );
}
