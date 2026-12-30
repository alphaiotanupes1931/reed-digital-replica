import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import { callFunction, Client, must, useAccount, useClients, useInvoices, useSave } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, invoiceBalance, invoiceStatus, sumMoney } from "@/lib/home-office";
import { areaCls, Choice, EmptyState, ErrorState, Field, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stat, StatusPill, useConfirm, useUnsavedGuard } from "@/components/home-office/ui";
import ClientDialog from "@/components/home-office/ClientDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PhaseStatus = "pending" | "in_progress" | "complete";
interface Phase { name: string; status: PhaseStatus }
interface Comment { author: string; message: string; created_at: string }
const PHASES: Phase[] = ["Discovery", "Design", "Development", "Launch"].map((name) => ({ name, status: "pending" }));
const PHASE_OPTIONS = [{ value: "pending", label: "Not started" }, { value: "in_progress", label: "In progress" }, { value: "complete", label: "Complete" }];
const TABS = [{ value: "invoices", label: "Invoices" }, { value: "project", label: "Project" }, { value: "contract", label: "Contract" }, { value: "payments", label: "Card payments" }] as const;

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { userId } = useAccount();
  const clients = useClients();
  const invoices = useInvoices();
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("invoices");
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedGuard(dirty);
  const client = clients.data?.find((c) => c.id === id);
  const remove = useSave(() => must(supabase.from("clients").delete().eq("id", id!).eq("owner_user_id", userId).select("id").single()), {
    success: "Client deleted", onSuccess: () => navigate("/home-office/clients", { replace: true }),
  });

  const failed = clients.error ?? invoices.error;
  if (failed) return <Panel><ErrorState error={failed} retry={() => { clients.refetch(); invoices.refetch(); }} /></Panel>;
  if (clients.isPending || invoices.isPending || (!client && clients.isFetching)) return <Panel flush><ListSkeleton rows={6} /></Panel>;
  if (!client) return <Panel><EmptyState title="Client not found" body="They may have been deleted." action={<Button variant="ink" asChild><Link to="/home-office/clients">All clients</Link></Button>} /></Panel>;

  const theirs = invoices.data.filter((i) => i.client_id === client.id);
  const paid = theirs.filter((i) => i.status === "paid");
  const phases = (Array.isArray(client.phases) ? client.phases : []) as unknown as Phase[];
  const changeTab = async (next: typeof tab) => {
    if (dirty && !(await confirm({ title: "Leave without saving?", body: "Your changes in this section haven't been saved yet.", confirm: "Discard changes" }))) return;
    setDirty(false);
    setTab(next);
  };

  return (
    <>
      <PageHeader back={{ to: "/home-office/clients", label: "Client Portal" }} title={client.company_name}
        description={[client.owner_name, client.email, client.phone].filter(Boolean).join(" · ")}
        actions={<><Button variant="soft" onClick={() => setEditing(true)}>Edit details</Button><Button variant="ink" asChild><Link to={`/home-office/invoices/new?client=${client.id}`}>New invoice</Link></Button></>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Outstanding" value={formatMoney(sumMoney(theirs.map(invoiceBalance)))} />
        <Stat label="Paid to date" value={formatMoney(sumMoney(paid.map(billedAmount)))} detail={`${paid.length} of ${theirs.length} invoices`} />
        <Stat label="Project" value={phases.length ? `${phases.filter((p) => p.status === "complete").length} of ${phases.length}` : "Not set"} detail={phases.length ? "phases complete" : "Add phases under Project"} />
      </div>
      {client.notes && <Panel className="mb-6" title="Private notes"><p className="whitespace-pre-wrap text-sm leading-relaxed">{client.notes}</p></Panel>}
      <div className="mb-4"><Segmented label="Client section" value={tab} onChange={changeTab} options={[...TABS]} /></div>

      {tab === "invoices" && (
        <Panel flush>
          {theirs.length === 0 ? <EmptyState title="No invoices for this client" body="Create one and it appears here and in their portal." action={<Button variant="ink" asChild><Link to={`/home-office/invoices/new?client=${client.id}`}>New invoice</Link></Button>} /> : (
            <ul className="divide-y divide-border/70">
              {theirs.map((i) => (
                <li key={i.id}>
                  <Link to={`/home-office/invoices/${i.id}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-accent/60 focus-visible:outline-offset-[-2px] md:px-6">
                    <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{i.service}</span><span className="text-[13px] text-muted-foreground">{i.invoice_number} · Due {formatDate(i.due_date)}</span></span>
                    <span className="flex shrink-0 items-center gap-4"><StatusPill status={invoiceStatus(i)} /><span className="text-[15px] font-medium tabular-nums">{formatMoney(billedAmount(i))}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {tab === "project" && <Project key={client.id} client={client} onDirty={setDirty} />}
      {tab === "contract" && <Contract key={client.id} client={client} onDirty={setDirty} />}
      {tab === "payments" && <Payments clientId={client.id} />}

      <div className="mt-10 flex justify-end">
        <Button variant="danger" disabled={remove.isPending} onClick={async () => {
          if (await confirm({ title: `Delete ${client.company_name}?`, body: theirs.length ? `This also deletes their ${theirs.length} ${theirs.length === 1 ? "invoice" : "invoices"}, project and contract. It can't be undone.` : "Their project and contract are deleted too. This can't be undone.", confirm: "Delete client" })) remove.mutate();
        }}>Delete client</Button>
      </div>
      <ClientDialog open={editing} onOpenChange={setEditing} client={client} />
    </>
  );
}

function useClientSave(client: Client, success: string, onSuccess?: () => void) {
  const { userId } = useAccount();
  return useSave((patch: TablesUpdate<"clients">) => must(supabase.from("clients").update(patch).eq("id", client.id).eq("owner_user_id", userId).select("id").single()), { success, onSuccess });
}

/** Reads "$500", "500-800" or "500 to 800"; anything else means no estimate. */
const costRange = (raw: string): [number, number] | null => {
  const n = raw.replace(/[$,\s]/g, "").split(/[-–—]|to/i).map(parseFloat).filter((v) => !isNaN(v));
  return n.length ? [Math.min(...n), Math.max(...n)] : null;
};

function Project({ client, onDirty }: { client: Client; onDirty: (d: boolean) => void }) {
  const [form, setForm] = useState({
    project_type: client.project_type ?? "", scope_of_work: client.scope_of_work ?? "", project_build_cost: client.project_build_cost ?? "",
    project_maintenance_cost: client.project_maintenance_cost ?? "", maintenance_plan: client.maintenance_plan ?? "",
  });
  const stored = client.phases as unknown as Phase[];
  const [phases, setPhases] = useState<Phase[]>(Array.isArray(stored) && stored.length ? stored : PHASES);
  const save = useClientSave(client, "Project saved", () => onDirty(false));
  const saveComments = useClientSave(client, "Comment deleted");
  const comments = (Array.isArray(client.sow_comments) ? client.sow_comments : []) as unknown as Comment[];
  const bind = (k: keyof typeof form) => ({ value: form[k], onChange: (e: { target: { value: string } }) => { onDirty(true); setForm((f) => ({ ...f, [k]: e.target.value })); } });
  const change = (next: Phase[]) => { onDirty(true); setPhases(next); };
  const [build, upkeep] = [costRange(form.project_build_cost), costRange(form.project_maintenance_cost)];
  const low = build && build[0] + (upkeep?.[0] ?? 0), high = build && build[1] + (upkeep?.[1] ?? 0);
  const estimate = build ? (low === high ? formatMoney(low) : `${formatMoney(low)} to ${formatMoney(high)}`) : null;

  return (
    <form className="grid gap-6" onSubmit={(e) => {
      e.preventDefault();
      const kept = phases.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name);
      setPhases(kept);
      save.mutate({
        project_type: form.project_type.trim() || null, scope_of_work: form.scope_of_work.trim() || null, project_build_cost: form.project_build_cost.trim() || null,
        project_maintenance_cost: form.project_maintenance_cost.trim() || null, project_estimated_total: estimate ?? client.project_estimated_total,
        maintenance_plan: form.maintenance_plan.trim() || null, phases: kept as unknown as Json,
      });
    }}>
      <Panel title="Phases" action={<Button type="button" variant="quiet" className="h-8 text-[13px]" onClick={() => change(phases.map((p) => ({ ...p, status: "complete" })))}>Mark all complete</Button>}>
        <ol className="space-y-2.5">
          {phases.map((p, n) => (
            <li key={n} className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 rounded-2xl border p-2.5 transition-colors sm:grid-cols-[minmax(0,1fr)_11rem_auto]", p.status === "complete" ? "border-success/40 bg-success/5" : "border-border/80")}>
              <input aria-label={`Phase ${n + 1} name`} value={p.name} maxLength={80} placeholder="Phase name" onChange={(e) => change(phases.map((x, i) => (i === n ? { ...x, name: e.target.value } : x)))} className={cn(inputCls, "col-span-2 sm:col-span-1")} />
              <Choice aria-label={`Phase ${n + 1} status`} value={p.status} options={PHASE_OPTIONS} onChange={(v) => change(phases.map((x, i) => (i === n ? { ...x, status: v as PhaseStatus } : x)))} />
              <Button type="button" variant="quiet" className="h-11 text-[13px]" aria-label={`Remove phase ${n + 1}`} onClick={() => change(phases.filter((_, i) => i !== n))}>Remove</Button>
            </li>
          ))}
        </ol>
        <Button type="button" variant="soft" className="mt-4" onClick={() => change([...phases, { name: "", status: "pending" }])}>Add phase</Button>
      </Panel>
      <Panel title="Scope and pricing">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project type" optional>{(p) => <input {...p} {...bind("project_type")} maxLength={120} placeholder="Website" className={inputCls} />}</Field>
          <Field label="Maintenance plan" optional>{(p) => <input {...p} {...bind("maintenance_plan")} maxLength={100} className={inputCls} />}</Field>
          <Field label="Build cost" optional hint="One price or a range, like 500-800.">{(p) => <input {...p} {...bind("project_build_cost")} maxLength={60} className={inputCls} />}</Field>
          <Field label="Monthly maintenance" optional hint={estimate ? `Estimated first bill: ${estimate}` : undefined}>{(p) => <input {...p} {...bind("project_maintenance_cost")} maxLength={60} className={inputCls} />}</Field>
          <Field label="Scope of work" optional className="sm:col-span-2">{(p) => <textarea {...p} {...bind("scope_of_work")} rows={7} className={areaCls} />}</Field>
        </div>
      </Panel>
      {comments.length > 0 && (
        <Panel title="Client comments" flush>
          <ul className="divide-y divide-border/70">
            {comments.map((c, n) => (
              <li key={n} className="flex items-start justify-between gap-4 px-5 py-4 text-sm md:px-6">
                <div><p className="whitespace-pre-wrap">{c.message}</p><p className="mt-1 text-[13px] text-muted-foreground">{c.author === "client" ? client.company_name : "You"} · {formatDate(c.created_at)}</p></div>
                <Button type="button" variant="quiet" className="h-8 text-[13px]" onClick={() => saveComments.mutate({ sow_comments: comments.filter((_, i) => i !== n) as unknown as Json })}>Delete</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="flex justify-end"><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save project"}</Button></div>
    </form>
  );
}

const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function Contract({ client, onDirty }: { client: Client; onDirty: (d: boolean) => void }) {
  const confirm = useConfirm();
  const [text, setText] = useState(client.contract_text ?? "");
  const saveText = useClientSave(client, "Contract saved", () => onDirty(false));
  const publish = useClientSave(client, client.contract_hidden ? "Contract shared with the client" : "Contract hidden from the client", () => onDirty(false));
  const clear = useClientSave(client, "Signature cleared");
  const signed = client.contract_signed_name && client.contract_signed_at;
  const print = () => {
    const w = window.open("", "_blank", "width=900,height=1000");
    if (!w) return toast.error("Allow pop-ups for this site to print the contract.");
    w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contract for ${escapeHtml(client.company_name)}</title><style>
      @page{margin:.75in} body{font-family:'Figtree',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#171512;font-size:13px;line-height:1.7} h1{font-size:22px;font-weight:600;letter-spacing:-.02em;margin:0 0 4px} p{color:#77716a;margin:0 0 28px}
      div{white-space:pre-wrap} footer{margin-top:48px;border-top:1px solid #171512;padding-top:16px} .s{font-family:'Snell Roundhand','Brush Script MT',cursive;font-size:32px}</style></head><body>
      <h1>Contract</h1><p>${escapeHtml(client.company_name)} · ${escapeHtml(client.email)}</p><div>${escapeHtml(text)}</div>
      <footer>${signed ? `<div class="s">${escapeHtml(client.contract_signed_name!)}</div>Signed ${escapeHtml(new Date(client.contract_signed_at!).toLocaleString("en-US"))}` : "Not signed yet"}</footer>
      <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
    w.document.close();
  };
  return (
    <Panel title="Contract" description={signed ? `Signed by ${client.contract_signed_name} on ${formatDate(client.contract_signed_at)}.` : client.contract_hidden ? "Only you can see this. Share it when it's ready to sign." : "Shared with the client and waiting for a signature."}
      action={<div className="flex flex-wrap gap-2">
        <Button variant="quiet" className="h-9" disabled={!text.trim()} onClick={print}>Print or save PDF</Button>
        {signed && <Button variant="quiet" className="h-9" onClick={async () => { if (await confirm({ title: "Clear the signature?", body: "The client will need to sign again.", confirm: "Clear signature" })) clear.mutate({ contract_signed_name: null, contract_signed_at: null }); }}>Clear signature</Button>}
      </div>}>
      <Field label="Contract text" hint={signed ? "This contract is signed. Clear the signature to change the text." : undefined}>
        {(p) => <textarea {...p} value={text} rows={16} readOnly={!!signed} onChange={(e) => { onDirty(true); setText(e.target.value); }} placeholder="Paste or write the agreement here." className={areaCls} />}
      </Field>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="soft" disabled={publish.isPending || (client.contract_hidden && !text.trim())} onClick={() => publish.mutate({ contract_hidden: !client.contract_hidden, ...(signed ? {} : { contract_text: text.trim() || null }) })}>{client.contract_hidden ? "Save and share with client" : "Hide from client"}</Button>
        {!signed && <Button variant="ink" disabled={saveText.isPending} onClick={() => saveText.mutate({ contract_text: text.trim() || null })}>{saveText.isPending ? "Saving…" : "Save contract"}</Button>}
      </div>
    </Panel>
  );
}

interface History { payments: { amount: number; date: string; service: string | null; kind: string }[]; total: number }
function Payments({ clientId }: { clientId: string }) {
  const { userId } = useAccount();
  const history = useQuery({ queryKey: ["ho", userId, "payments", clientId], staleTime: 60_000, retry: 1, queryFn: () => callFunction<History & Record<string, unknown>>("invoice-admin", { action: "get_payment_history", client_id: clientId }) });
  return (
    <Panel flush title="Card payments" description="Read from Stripe, including the card fee. Zelle and cash payments are shown on their invoices.">
      {history.isError ? <ErrorState error={history.error} retry={() => history.refetch()} /> : history.isPending ? <ListSkeleton rows={3} /> : history.data.payments.length === 0
        ? <EmptyState title="No card payments" body="Payments this client makes by card will show up here." />
        : (
          <ul className="divide-y divide-border/70">
            {history.data.payments.map((p, n) => (
              <li key={n} className="flex items-center justify-between gap-4 px-5 py-4 md:px-6">
                <span><span className="block text-[15px] font-medium">{p.service || "Payment"}</span><span className="text-[13px] text-muted-foreground">{formatDate(p.date)}{p.kind === "subscription" ? " · Monthly" : ""}</span></span>
                <span className="font-medium tabular-nums">{formatMoney(p.amount)}</span>
              </li>
            ))}
            <li className="flex justify-between px-5 py-4 font-semibold md:px-6"><span>Total</span><span className="tabular-nums">{formatMoney(history.data.total)}</span></li>
          </ul>
        )}
    </Panel>
  );
}
