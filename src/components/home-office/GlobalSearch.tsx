import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useEstimates, useInvoices } from "@/hooks/use-home-office";
import { formatDate, formatMoney, billedAmount, friendlyError } from "@/lib/home-office";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

/** Escapes a term for a PostgREST `ilike` inside `or(...)`. */
export const likeTerm = (q: string) => `"%${q.replace(/[\\%_]/g, "\\$&").replace(/["\\]/g, "\\$&")}%"`;

const rowCls = "flex flex-col items-start gap-0.5 rounded-md px-3 py-3 text-lg data-[selected=true]:bg-secondary data-[selected=true]:text-foreground";

export default function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { userId } = useAccount();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const invoices = useInvoices();
  const estimates = useEstimates();

  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (!open) setQ(""); }, [open]);

  const results = useQuery({
    queryKey: ["ho", userId, "search", term],
    enabled: open && term.length > 1,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const like = likeTerm(term);
      const [clients, notes, tasks] = await Promise.all([
        must(supabase.from("clients").select("id, company_name, owner_name, email").eq("owner_user_id", userId).is("removed_at", null)
          .or(`company_name.ilike.${like},owner_name.ilike.${like},email.ilike.${like}`).order("company_name").limit(6)),
        must(supabase.from("daily_notes").select("id, title, content, updated_at").eq("owner_user_id", userId)
          .or(`title.ilike.${like},content.ilike.${like}`).order("updated_at", { ascending: false }).limit(6)),
        must(supabase.from("planner_tasks").select("id, title, task_date").eq("owner_user_id", userId)
          .or(`title.ilike.${like}`).order("task_date", { ascending: false }).limit(6)),
      ]);
      return { clients: clients ?? [], notes: notes ?? [], tasks: tasks ?? [] };
    },
  });

  const needle = term.toLowerCase();
  const matches = needle.length > 1
    ? (invoices.data ?? []).filter((i) => [i.invoice_number, i.service, i.clients?.company_name, i.clients?.email].some((v) => v?.toLowerCase().includes(needle))).slice(0, 6)
    : [];
  const prices = needle.length > 1
    ? (estimates.data ?? []).filter((e) => [e.estimate_number, e.service, e.clients?.company_name].some((v) => v?.toLowerCase().includes(needle))).slice(0, 6)
    : [];
  const { clients, notes, tasks } = results.data ?? { clients: [], notes: [], tasks: [] };
  const go = (to: string) => { onOpenChange(false); navigate(to); };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false} label="Search your Home Office">
      <CommandInput className="h-14 text-lg" value={q} onValueChange={setQ} placeholder="What are you looking for?" />
      <CommandList className="max-h-[60svh] p-2">
        {term.length < 2 ? (
          <p className="py-10 text-center text-base text-foreground/70">Type a name or a word. We look in invoices, clients, notes and your planner.</p>
        ) : results.isError || invoices.isError ? (
          <p role="alert" className="py-10 text-center text-base text-destructive">{friendlyError(results.error ?? invoices.error)}</p>
        ) : results.isPending || invoices.isPending ? (
          <p role="status" className="py-10 text-center text-base text-foreground/70">Searching…</p>
        ) : (
          <CommandEmpty>Nothing matches “{term}”.</CommandEmpty>
        )}
        {term.length > 1 && !results.isError && (
          <>
            {matches.length > 0 && (
              <CommandGroup heading="Invoices">
                {matches.map((i) => (
                  <CommandItem key={i.id} value={`invoice-${i.id}`} className={rowCls} onSelect={() => go(`/home-office/invoices/${i.id}`)}>
                    <span className="font-medium">{i.invoice_number} · {i.service}</span>
                    <span className="text-base text-foreground/70">{i.clients?.company_name} · {formatMoney(billedAmount(i))}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {prices.length > 0 && (
              <CommandGroup heading="Estimates">
                {prices.map((e) => (
                  <CommandItem key={e.id} value={`estimate-${e.id}`} className={rowCls} onSelect={() => go(`/home-office/estimates/${e.id}`)}>
                    <span className="font-medium">{e.estimate_number} · {e.service}</span>
                    <span className="text-base text-foreground/70">{e.clients?.company_name} · {formatMoney(e.price)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {clients.length > 0 && (
              <CommandGroup heading="Clients">
                {clients.map((c) => (
                  <CommandItem key={c.id} value={`client-${c.id}`} className={rowCls} onSelect={() => go(`/home-office/clients/${c.id}`)}>
                    <span className="font-medium">{c.company_name}</span>
                    <span className="text-base text-foreground/70">{c.email}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {notes.length > 0 && (
              <CommandGroup heading="Notes">
                {notes.map((n) => (
                  <CommandItem key={n.id} value={`note-${n.id}`} className={rowCls} onSelect={() => go(`/home-office/notes?note=${n.id}`)}>
                    <span className="line-clamp-1 font-medium">{n.title || n.content.split("\n")[0] || "Note with no title"}</span>
                    <span className="text-base text-foreground/70">Last changed {formatDate(n.updated_at)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {tasks.length > 0 && (
              <CommandGroup heading="Planner">
                {tasks.map((t) => (
                  <CommandItem key={t.id} value={`task-${t.id}`} className={rowCls} onSelect={() => go(`/home-office/planner?day=${t.task_date}`)}>
                    <span className="font-medium">{t.title}</span>
                    <span className="text-base text-foreground/70">{formatDate(t.task_date)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
