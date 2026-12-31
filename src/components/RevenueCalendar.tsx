import { useMemo, useState } from "react";
import { addMonths, billedAmount, daysInMonth, formatDate, formatMoney, formatMonth, InvoiceLike, sumMoney, todayISO, toISODate } from "@/lib/home-office";
import { Panel, Segmented, Stepper } from "@/components/home-office/ui";
import { cn } from "@/lib/utils";

type PaidInvoice = InvoiceLike & { id: string; paid_at?: string | null; clients?: { company_name: string } | null };
const compact = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

/** Paid invoices by the day the money came in. */
export default function RevenueCalendar({ invoices }: { invoices: PaidInvoice[] }) {
  const today = todayISO();
  const [view, setView] = useState<"month" | "year">("month");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const paid = useMemo(() => invoices.filter((i) => i.status === "paid" && i.paid_at).map((i) => ({ ...i, day: toISODate(new Date(i.paid_at!)) })), [invoices]);
  const within = (prefix: string) => paid.filter((p) => p.day.startsWith(prefix));
  const total = (prefix: string) => sumMoney(within(prefix).map(billedAmount));
  const year = month.slice(0, 4);
  const prefix = view === "month" ? month : year;
  const move = (n: number) => { setMonth(addMonths(month, view === "month" ? n : n * 12)); setSelected(null); };
  const [y, m] = month.split("-").map(Number);
  const cells = [...Array<null>(new Date(y, m - 1, 1).getDay()).fill(null), ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const listed = within(selected ?? prefix).sort((a, b) => b.day.localeCompare(a.day));
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Stepper unit={view} label={view === "month" ? formatMonth(month) : year} onPrev={() => move(-1)} onNext={() => move(1)} />
          <Segmented label="Calendar range" value={view} onChange={(v) => { setView(v); setSelected(null); }} options={[{ value: "month", label: "Month" }, { value: "year", label: "Year" }]} />
        </div>
        {view === "month" ? (
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="pb-2 text-xs text-muted-foreground">{d}</span>)}
            {cells.map((d, n) => {
              if (!d) return <span key={n} />;
              const t = total(d);
              return (
                <button key={d} type="button" disabled={!t} aria-pressed={selected === d} aria-label={`${formatDate(d)}, ${formatMoney(t)}`} onClick={() => setSelected(selected === d ? null : d)}
                  className={cn("flex h-14 flex-col items-center justify-center rounded-md text-sm tabular-nums transition-colors sm:h-16", selected === d ? "bg-foreground text-background" : t ? "bg-brand/10 hover:bg-brand/20" : "text-muted-foreground", d === today && selected !== d && "font-semibold text-brand-ink")}>
                  {Number(d.slice(8))}{t > 0 && <span className="text-[11px] font-medium">{compact(t)}</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((k) => (
              <button key={k} type="button" onClick={() => { setMonth(k); setView("month"); }} className="rounded-md border border-border p-3.5 text-left transition-colors hover:border-primary">
                <span className="block text-[13px] text-muted-foreground">{formatDate(`${k}-01`, { month: "long" })}</span><span className="mt-1 block font-display text-lg font-semibold tabular-nums">{compact(total(k))}</span>
              </button>
            ))}
          </div>
        )}
      </Panel>
      <Panel title={selected ? formatDate(selected) : view === "month" ? formatMonth(month) : year} description={`${formatMoney(total(selected ?? prefix))} received`}>
        {listed.length === 0 ? <p className="text-sm text-muted-foreground">No payments in this period.</p> : (
          <ul className="space-y-4">{listed.map((i) => <li key={i.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{i.clients?.company_name || "Client"}</span><span className="text-[13px] text-muted-foreground">{i.service} · {formatDate(i.day, { month: "short", day: "numeric" })}</span></span><span className="font-medium tabular-nums">{formatMoney(billedAmount(i))}</span></li>)}</ul>
        )}
      </Panel>
    </div>
  );
}
