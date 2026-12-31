import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useClients, useInvoices, useUnreadMessages } from "@/hooks/use-home-office";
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
  const unread = useUnreadMessages();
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
      <PageHeader title="Clients" description="The people and businesses you do work for."
        actions={<Button variant="ink" onClick={() => setAdding(true)}>Add a client</Button>} />
      {(clients.data?.length ?? 0) > 5 && (
        <input type="search" aria-label="Find a client" placeholder="Find a client by name" value={q} className={cn(inputCls, "mb-4 sm:max-w-xs")}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
      )}
      <Panel flush>
        {failed ? <ErrorState error={failed} retry={() => { clients.refetch(); invoices.refetch(); }} />
          : clients.isPending || invoices.isPending ? <ListSkeleton />
          : clients.data.length === 0 ? <EmptyState title="No clients yet" body="Add a client first. Then you can send them an invoice." action={<Button variant="ink" onClick={() => setAdding(true)}>Add a client</Button>} />
          : shown.length === 0 ? <EmptyState title="No client with that name" body="Check the spelling, or see everyone." action={<Button variant="soft" onClick={() => setParams({}, { replace: true })}>See all clients</Button>} />
          : (
            <ul className="divide-y divide-border">
              {shown.map((c) => {
                const info = byClient.get(c.id);
                const owed = sumMoney(info?.owed ?? []);
                const news = unread.data?.some((m) => m.client_id === c.id);
                return (
                  <li key={c.id}>
                    <Link to={`/home-office/clients/${c.id}${news ? "?tab=messages" : ""}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-7">
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-medium">{c.company_name}</span>
                        <span className={cn("block truncate text-base", news ? "font-medium text-brand-ink" : "text-foreground/70")}>{news ? "New message" : c.owner_name || c.email}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-lg font-medium tabular-nums">{owed > 0 ? `Owes ${formatMoney(owed)}` : "Owes nothing"}</span>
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
