import { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, useClients, useInvoices } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, invoiceBalance, invoiceStatus, sumMoney, toISODate, todayISO } from "@/lib/home-office";
import { EmptyState, ErrorState, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, StatusPill } from "@/components/home-office/ui";
import RevenueCalendar from "@/components/RevenueCalendar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "All" }, { value: "draft", label: "Drafts" }, { value: "sent", label: "Sent" },
  { value: "overdue", label: "Overdue" }, { value: "paid", label: "Paid" }, { value: "archived", label: "Archived" },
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

  const all = useMemo(() => invoices.data ?? [], [invoices.data]);
  const stats = useMemo(() => {
    const year = todayISO().slice(0, 4);
    const overdue = all.filter((i) => invoiceStatus(i) === "overdue");
    const paid = all.filter((i) => i.status === "paid");
    return {
      outstanding: sumMoney(all.map(invoiceBalance)), open: all.filter((i) => invoiceBalance(i) > 0).length,
      overdue: sumMoney(overdue.map(invoiceBalance)), overdueCount: overdue.length,
      paidYear: sumMoney(paid.filter((i) => i.paid_at && toISODate(new Date(i.paid_at)).startsWith(year)).map(billedAmount)), year,
    };
  }, [all]);

  const needle = q.trim().toLowerCase();
  const shown = all.filter((i) => {
    const s = invoiceStatus(i);
    if (filter === "all" ? s === "archived" : s !== filter) return false;
    return !needle || [i.invoice_number, i.service, i.clients?.company_name].some((v) => v?.toLowerCase().includes(needle));
  });

  return (
    <>
      <PageHeader title="Invoices" description="Create, send and follow every invoice."
        actions={<Button variant="ink" asChild><Link to="/home-office/invoices/new">New invoice</Link></Button>} />
      {invoices.isError ? <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Outstanding" value={invoices.isPending ? "…" : formatMoney(stats.outstanding)} detail={invoices.data && `${stats.open} waiting on payment`} />
            <Stat label="Overdue" value={invoices.isPending ? "…" : formatMoney(stats.overdue)} tone={stats.overdueCount ? "bad" : undefined} detail={invoices.data && (stats.overdueCount ? `${stats.overdueCount} past the due date` : "Nothing past due")} />
            <Stat label={`Paid in ${stats.year}`} value={invoices.isPending ? "…" : formatMoney(stats.paidYear)} detail="Before card fees" />
          </div>
          <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <Segmented label="View" value={view} onChange={(v) => set("view", v === "list" ? "" : v)} options={[{ value: "list", label: "Invoices" }, { value: "calendar", label: "Revenue calendar" }]} />
            {view === "list" && (
              <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
                <Segmented label="Filter by status" value={filter} onChange={(v) => set("status", v === "all" ? "" : v)} options={FILTERS} />
                <input type="search" aria-label="Filter invoices" placeholder="Filter by number or client" value={q} onChange={(e) => set("q", e.target.value)} className={cn(inputCls, "h-10 rounded-full lg:w-56")} />
              </div>
            )}
          </div>
          {view === "calendar" ? <RevenueCalendar invoices={all} /> : (
            <Panel flush>
              {invoices.isPending ? <ListSkeleton /> : shown.length === 0 ? (
                all.length === 0 ? (
                  clients.data?.length === 0
                    ? <EmptyState title="Start with a client" body="Add who you're billing, then create their first invoice." action={<Button variant="ink" asChild><Link to="/home-office/clients?new=1">Add a client</Link></Button>} />
                    : <EmptyState title="No invoices yet" body="Your first invoice takes about a minute. Totals and numbering are handled for you." action={<Button variant="ink" asChild><Link to="/home-office/invoices/new">New invoice</Link></Button>} />
                ) : <EmptyState title="No invoices match" body="Try another status or clear the filter." action={<Button variant="soft" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
              ) : (
                <ul className="divide-y divide-border/70">
                  {shown.map((i) => (
                    <li key={i.id}>
                      <Link to={`/home-office/invoices/${i.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-accent/60 focus-visible:outline-offset-[-2px] xl:grid-cols-[6.5rem_minmax(0,1fr)_9rem_6rem_8rem] md:px-6">
                        <span className="hidden text-sm tabular-nums text-muted-foreground xl:block">{i.invoice_number}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-medium">{i.clients?.company_name ?? "Client"}</span>
                          <span className="block truncate text-[13px] text-muted-foreground"><span className="xl:hidden">{i.invoice_number} · </span>{i.service}</span>
                        </span>
                        <span className="order-last text-[13px] text-muted-foreground xl:order-none">{i.status === "paid" ? `Paid ${formatDate(i.paid_at)}` : `Due ${formatDate(i.due_date)}`}</span>
                        <span className="order-last justify-self-end xl:order-none xl:justify-self-start"><StatusPill status={invoiceStatus(i)} /></span>
                        <span className="justify-self-end text-[15px] font-medium tabular-nums">{formatMoney(billedAmount(i))}{i.payment_plan === "monthly" && <span className="text-[13px] font-normal text-muted-foreground"> /mo</span>}</span>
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
