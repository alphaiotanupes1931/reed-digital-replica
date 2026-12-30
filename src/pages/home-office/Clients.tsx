import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useClients, useInvoices } from "@/hooks/use-home-office";
import { formatMoney, invoiceBalance, sumMoney } from "@/lib/home-office";
import { EmptyState, ErrorState, inputCls, ListSkeleton, PageHeader, Panel } from "@/components/home-office/ui";
import ClientDialog from "@/components/home-office/ClientDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Clients() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(params.has("new"));
  const clients = useClients();
  const invoices = useInvoices();
  const q = params.get("q") ?? "";
  const byClient = useMemo(() => {
    const m = new Map<string, { count: number; owed: number[] }>();
    for (const i of invoices.data ?? []) {
      const e = m.get(i.client_id) ?? { count: 0, owed: [] };
      e.count++;
      e.owed.push(invoiceBalance(i));
      m.set(i.client_id, e);
    }
    return m;
  }, [invoices.data]);
  const needle = q.trim().toLowerCase();
  const shown = (clients.data ?? []).filter((c) => !needle || [c.company_name, c.owner_name, c.email].some((v) => v?.toLowerCase().includes(needle)));
  const failed = clients.error ?? invoices.error;

  return (
    <>
      <PageHeader title="Client Portal" description="Everyone you work with, their projects and what they owe."
        actions={<><Button variant="soft" asChild><Link to="/portal" target="_blank">View as a client</Link></Button><Button variant="ink" onClick={() => setAdding(true)}>Add client</Button></>} />
      {(clients.data?.length ?? 0) > 5 && (
        <input type="search" aria-label="Filter clients" placeholder="Filter by name or email" value={q} className={cn(inputCls, "mb-4 rounded-full sm:max-w-xs")}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
      )}
      <Panel flush>
        {failed ? <ErrorState error={failed} retry={() => { clients.refetch(); invoices.refetch(); }} />
          : clients.isPending || invoices.isPending ? <ListSkeleton />
          : clients.data.length === 0 ? <EmptyState title="No clients yet" body="Add a client to start invoicing them and tracking their project." action={<Button variant="ink" onClick={() => setAdding(true)}>Add client</Button>} />
          : shown.length === 0 ? <EmptyState title="No clients match" body="Check the spelling or clear the filter." action={<Button variant="soft" onClick={() => setParams({}, { replace: true })}>Clear filter</Button>} />
          : (
            <ul className="divide-y divide-border/70">
              {shown.map((c) => {
                const info = byClient.get(c.id);
                const owed = sumMoney(info?.owed ?? []);
                return (
                  <li key={c.id}>
                    <Link to={`/home-office/clients/${c.id}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-accent/60 focus-visible:outline-offset-[-2px] md:px-6">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium">{c.company_name}</span>
                        <span className="block truncate text-[13px] text-muted-foreground">{c.owner_name ? `${c.owner_name} · ` : ""}{c.email}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[15px] font-medium tabular-nums">{owed > 0 ? formatMoney(owed) : "Nothing due"}</span>
                        <span className="block text-[13px] text-muted-foreground">{info?.count ?? 0} {info?.count === 1 ? "invoice" : "invoices"}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
      </Panel>
      <ClientDialog open={adding} onOpenChange={(o) => { setAdding(o); if (!o && params.has("new")) setParams({}, { replace: true }); }} onSaved={(id) => navigate(`/home-office/clients/${id}`)} />
    </>
  );
}
