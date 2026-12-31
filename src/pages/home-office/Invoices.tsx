import { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, useClients, useEstimates, useInvoices, useSendEmail } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, invoiceBalance, invoiceStatus, sumMoney, toISODate, todayISO } from "@/lib/home-office";
import { estimateState } from "@/lib/estimates";
import { Choice, EmptyState, ErrorState, EstimatePill, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, StatusPill } from "@/components/home-office/ui";
import RevenueCalendar from "@/components/RevenueCalendar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "All invoices" }, { value: "draft", label: "Not sent" }, { value: "sent", label: "Sent, not paid yet" },
  { value: "part", label: "Part paid" }, { value: "overdue", label: "Late" }, { value: "paid", label: "Paid" }, { value: "archived", label: "Put away" },
];

export default function Invoices() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const invoices = useInvoices();
  const clients = useClients();
  const filter = params.get("status") ?? "all";
  const view = params.get("view") ?? "list";
  const q = params.get("q") ?? "";
  const set = (key: string, value: string) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });

  // Card payments normally arrive on their own; this catches any the notification missed.
  const synced = useRef(false);
  const waiting = invoices.data?.some((i) => i.status !== "paid" && i.stripe_checkout_session_id);
  useEffect(() => {
    if (!waiting || synced.current) return;
    synced.current = true;
    callFunction<{ updated: number }>("invoice-admin", { action: "sync_payments" })
      .then((r) => { if (r.updated) qc.invalidateQueries({ queryKey: ["ho"] }); })
      .catch((e) => console.warn("Payment check skipped:", e.message));
  }, [waiting, qc]);

  const email = useSendEmail();
  const all = useMemo(() => invoices.data ?? [], [invoices.data]);
  const stats = useMemo(() => {
    const year = todayISO().slice(0, 4);
    const overdue = all.filter((i) => invoiceStatus(i) === "overdue");
    const paid = all.filter((i) => i.status === "paid");
    return {
      outstanding: sumMoney(all.map(invoiceBalance)), 
      overdue: sumMoney(overdue.map(invoiceBalance)), overdueCount: overdue.length,
      paidYear: sumMoney(paid.filter((i) => i.paid_at && toISODate(new Date(i.paid_at)).startsWith(year)).map(billedAmount)), year,
    };
  }, [all]);

  const late = all.filter((i) => invoiceStatus(i) === "overdue").sort((a, b) => a.due_date.localeCompare(b.due_date));
  const needle = q.trim().toLowerCase();
  const shown = all.filter((i) => {
    const s = invoiceStatus(i);
    if (filter === "all" ? s === "archived" : s !== filter) return false;
    return !needle || [i.invoice_number, i.service, i.clients?.company_name].some((v) => v?.toLowerCase().includes(needle));
  });

  return (
    <>
      <PageHeader title="Invoices" description="Bills you send to your clients."
        actions={<><Button variant="soft" asChild><Link to="/home-office/estimates/new">Make an estimate</Link></Button><Button variant="ink" asChild><Link to="/home-office/invoices/new">Make an invoice</Link></Button></>} />
      {invoices.isError ? <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Clients owe you" value={invoices.isPending ? "…" : formatMoney(stats.outstanding)} />
            <Stat label="Late" value={invoices.isPending ? "…" : formatMoney(stats.overdue)} tone={stats.overdueCount ? "bad" : undefined} />
            <Stat label={`Paid in ${stats.year}`} value={invoices.isPending ? "…" : formatMoney(stats.paidYear)} />
          </div>
          <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <Segmented label="View" value={view} onChange={(v) => set("view", v === "list" ? "" : v)} options={[{ value: "list", label: "Invoices" }, { value: "estimates", label: "Estimates" }, { value: "calendar", label: "Calendar of payments" }]} />
            {view === "list" && (
              <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
                <Choice aria-label="Which invoices to show" value={filter} onChange={(v) => set("status", v === "all" ? "" : v)} options={FILTERS} className="lg:w-60" />
                <input type="search" aria-label="Find an invoice" placeholder="Find by client name" value={q} onChange={(e) => set("q", e.target.value)} className={cn(inputCls, "lg:w-64")} />
              </div>
            )}
          </div>
          {view === "list" && filter === "all" && !needle && late.length > 0 && (
            <Panel flush className="mb-6 border-destructive/40" title="Late" description="These clients should have paid by now.">
              <ul className="divide-y divide-border">
                {late.slice(0, 5).map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4 md:px-7">
                    <Link to={`/home-office/invoices/${i.id}`} className="min-w-0 flex-1 basis-48">
                      <span className="block truncate text-lg font-medium underline underline-offset-4">{i.clients?.company_name ?? "Client"}</span>
                      <span className="block text-base text-foreground/70">Was due {formatDate(i.due_date)}{i.last_reminder_at && ` · Reminded ${formatDate(i.last_reminder_at, { month: "short", day: "numeric" })}`}</span>
                    </Link>
                    <span className="text-lg font-medium tabular-nums">{formatMoney(invoiceBalance(i))}</span>
                    <Button variant="soft" disabled={email.isPending || i.hidden_from_client} aria-label={`Send a reminder to ${i.clients?.company_name ?? "client"}`} onClick={() => email.mutate({ kind: "reminder", id: i.id })}>Send a reminder</Button>
                  </li>
                ))}
                {late.length > 5 && <li className="px-5 py-4 md:px-7"><Button variant="quiet" onClick={() => set("status", "overdue")}>See all {late.length} late invoices</Button></li>}
              </ul>
            </Panel>
          )}
          {view === "estimates" ? <Estimates /> : view === "calendar" ? <RevenueCalendar invoices={all} /> : (
            <Panel flush>
              {invoices.isPending ? <ListSkeleton /> : shown.length === 0 ? (
                all.length === 0 ? (
                  clients.data?.length === 0
                    ? <EmptyState title="Add a client first" body="Put in who you are billing. Then you can make their invoice." action={<Button variant="ink" asChild><Link to="/home-office/clients?new=1">Add a client</Link></Button>} />
                    : <EmptyState title="No invoices yet" body="Press the button to make your first one. We add up the total for you." action={<Button variant="ink" asChild><Link to="/home-office/invoices/new">Make an invoice</Link></Button>} />
                ) : <EmptyState title="No invoices found" body="Try another name, or see them all." action={<Button variant="soft" onClick={() => setParams({}, { replace: true })}>See all invoices</Button>} />
              ) : (
                <ul className="divide-y divide-border">
                  {shown.map((i) => (
                    <li key={i.id}>
                      <Link to={`/home-office/invoices/${i.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-secondary focus-visible:outline-offset-[-2px] xl:grid-cols-[minmax(0,1fr)_11rem_7rem_9rem] md:px-7">
                        <span className="min-w-0">
                          <span className="block truncate text-lg font-medium">{i.clients?.company_name ?? "Client"}</span>
                          <span className="block truncate text-base text-foreground/70">{i.service}</span>
                        </span>
                        <span className="order-last text-base text-foreground/70 xl:order-none">{i.status === "paid" ? `Paid ${formatDate(i.paid_at)}` : `Due ${formatDate(i.due_date)}`}</span>
                        <span className="order-last justify-self-end xl:order-none xl:justify-self-start"><StatusPill status={invoiceStatus(i)} /></span>
                        <span className="justify-self-end text-lg font-medium tabular-nums">{formatMoney(billedAmount(i))}{i.payment_plan === "monthly" && <span className="text-base font-normal text-foreground/70"> a month</span>}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </>
      )}
    </>
  );
}

function Estimates() {
  const estimates = useEstimates();
  return (
    <Panel flush>
      {estimates.isError ? <ErrorState error={estimates.error} retry={() => estimates.refetch()} /> : estimates.isPending ? <ListSkeleton /> : estimates.data.length === 0
        ? <EmptyState title="No estimates yet" body="An estimate tells a client what a job will cost. When they say yes, one press turns it into an invoice." action={<Button variant="ink" asChild><Link to="/home-office/estimates/new">Make an estimate</Link></Button>} />
        : (
          <ul className="divide-y divide-border">
            {estimates.data.map((e) => (
              <li key={e.id}>
                <Link to={`/home-office/estimates/${e.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-7">
                  <span className="min-w-0 flex-1 basis-48"><span className="block truncate text-lg font-medium">{e.clients?.company_name ?? "Client"}</span><span className="block truncate text-base text-foreground/70">{e.service}</span></span>
                  <EstimatePill state={estimateState(e)} />
                  <span className="text-lg font-medium tabular-nums">{formatMoney(e.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  );
}
