import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useInvoices } from "@/hooks/use-home-office";
import { formatDate, formatMoney, billedAmount, friendlyError } from "@/lib/home-office";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

/** Escapes a term for a PostgREST `ilike` inside `or(...)`. */
export const likeTerm = (q: string) => `"%${q.replace(/[\\%_]/g, "\\$&").replace(/["\\]/g, "\\$&")}%"`;

const rowCls = "flex flex-col items-start gap-0.5 rounded-md px-3 py-2.5 data-[selected=true]:bg-secondary data-[selected=true]:text-foreground";

export default function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { userId } = useAccount();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const invoices = useInvoices();

  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (!open) setQ(""); }, [open]);

  const results = useQuery({
    queryKey: ["ho", userId, "search", term],
    enabled: open && term.length > 1,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const like = likeTerm(term);
      const [clients, notes, tasks] = await Promise.all([
        must(supabase.from("clients").select("id, company_name, owner_name, email").eq("owner_user_id", userId)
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
  const { clients, notes, tasks } = results.data ?? { clients: [], notes: [], tasks: [] };
  const go = (to: string) => { onOpenChange(false); navigate(to); };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false} label="Search your Home Office">
      <CommandInput value={q} onValueChange={setQ} placeholder="Search invoices, clients, notes and tasks" />
      <CommandList className="max-h-[60svh] p-2">
        {term.length < 2 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Type at least two characters.</p>
        ) : results.isError || invoices.isError ? (
          <p role="alert" className="py-10 text-center text-sm text-destructive">{friendlyError(results.error ?? invoices.error)}</p>
        ) : results.isPending || invoices.isPending ? (
          <p role="status" className="py-10 text-center text-sm text-muted-foreground">Searching…</p>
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
                    <span className="text-xs text-muted-foreground">{i.clients?.company_name} · {formatMoney(billedAmount(i))}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {clients.length > 0 && (
              <CommandGroup heading="Clients">
                {clients.map((c) => (
                  <CommandItem key={c.id} value={`client-${c.id}`} className={rowCls} onSelect={() => go(`/home-office/clients/${c.id}`)}>
                    <span className="font-medium">{c.company_name}</span>
                    <span className="text-xs text-muted-foreground">{c.email}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {notes.length > 0 && (
              <CommandGroup heading="Notes">
                {notes.map((n) => (
                  <CommandItem key={n.id} value={`note-${n.id}`} className={rowCls} onSelect={() => go(`/home-office/notes?note=${n.id}`)}>
                    <span className="line-clamp-1 font-medium">{n.title || n.content.split("\n")[0] || "Untitled note"}</span>
                    <span className="text-xs text-muted-foreground">Edited {formatDate(n.updated_at)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {tasks.length > 0 && (
              <CommandGroup heading="Planner">
                {tasks.map((t) => (
                  <CommandItem key={t.id} value={`task-${t.id}`} className={rowCls} onSelect={() => go(`/home-office/planner?day=${t.task_date}`)}>
                    <span className="font-medium">{t.title}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(t.task_date)}</span>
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
