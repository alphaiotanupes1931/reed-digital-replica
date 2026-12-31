import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePlaidLink } from "react-plaid-link";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { callFunction, fetchAll, must, useAccount, useSave } from "@/hooks/use-home-office";
import { formatDate, formatMoney, formatMonth, friendlyError, sumMoney } from "@/lib/home-office";
import { copyText, EmptyState, ErrorState, inputCls, ListSkeleton, PageHeader, Panel, Segmented, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type SharedSettings = Pick<Tables<"accountant_settings">, "published" | "show_bills" | "show_invoices" | "show_writeoffs" | "show_notes" | "show_taxes" | "share_token">;
type Txn = Pick<Tables<"bank_transactions">, "id" | "name" | "merchant_name" | "amount" | "category" | "txn_date" | "is_write_off">;
const SECTIONS = [["show_taxes", "Taxes and W-2 forms"], ["show_invoices", "Invoices and revenue"], ["show_bills", "Bills"], ["show_writeoffs", "Bank write-offs"], ["show_notes", "Notes"]] as const;

export default function Accounting() {
  const [tab, setTab] = useState<"share" | "banks">("share");
  return (
    <>
      <PageHeader title="Accounting" description="Share your books with an accountant, and sort bank transactions into write-offs."
        actions={<Segmented label="Section" value={tab} onChange={setTab} options={[{ value: "share", label: "Accountant access" }, { value: "banks", label: "Banks and write-offs" }]} />} />
      {tab === "share" ? <Share /> : <Banks />}
    </>
  );
}

function Share() {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [passcode, setPasscode] = useState("");
  const query = useQuery({ queryKey: ["ho", userId, "sharing"], queryFn: () => callFunction<{ settings: SharedSettings }>("accountant-admin", { action: "get_settings" }) });
  const update = useSave((patch: Partial<SharedSettings>) => callFunction("accountant-admin", { action: "update_settings", ...patch }));
  const generate = useSave(() => callFunction<{ passcode: string }>("accountant-admin", { action: "generate_share" }), { success: "New link and passcode ready", onSuccess: (r) => setPasscode(r.passcode) });
  const revoke = useSave(() => callFunction("accountant-admin", { action: "revoke_share" }), { success: "Link turned off", onSuccess: () => setPasscode("") });
  if (query.isError) return <Panel><ErrorState error={query.error} retry={() => query.refetch()} /></Panel>;
  if (query.isPending) return <Panel flush><ListSkeleton /></Panel>;
  const s = { ...query.data.settings, ...(update.isPending ? update.variables : {}) };
  const link = s.share_token ? `${window.location.origin}/accountant/${s.share_token}` : "";
  const copy = async (t: string, what: string) => { if (await copyText(t)) toast.success(`${what} copied`); else toast.error("Your browser blocked copying. Select the text and copy it."); };
  return (
    <div className="grid max-w-3xl gap-6">
      <Panel title="Share with your accountant" description={s.published ? "Anyone with the link and passcode can read the sections below. Nobody can change them." : "Sharing is off. Your link won't open until you turn it on."} action={<Switch aria-label="Sharing" checked={s.published} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ published: v })} />}>
        {link ? (
          <div className="grid gap-3">
            <div className="flex gap-2"><input readOnly aria-label="Accountant link" value={link} onFocus={(e) => e.target.select()} className={inputCls} /><Button variant="soft" className="h-11" onClick={() => copy(link, "Link")}>Copy</Button></div>
            {passcode ? (
              <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted px-4 py-3">
                <div><p className="text-[13px] text-muted-foreground">Passcode. Save it now, it's only shown once.</p><p className="mt-0.5 font-display text-2xl font-semibold tabular-nums tracking-widest">{passcode}</p></div>
                <Button variant="soft" onClick={() => copy(passcode, "Passcode")}>Copy</Button>
              </div>
            ) : <p className="text-[13px] text-muted-foreground">Lost the passcode? Create a new link to get another one.</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="soft" disabled={generate.isPending} onClick={async () => { if (await confirm({ title: "Create a new link?", body: "The current link and passcode will stop working.", confirm: "Create new link" })) generate.mutate(); }}>New link and passcode</Button>
              <Button variant="danger" disabled={revoke.isPending} onClick={async () => { if (await confirm({ title: "Turn off this link?", body: "Your accountant will lose access right away.", confirm: "Turn off link" })) revoke.mutate(); }}>Turn off link</Button>
            </div>
          </div>
        ) : <Button variant="ink" disabled={generate.isPending} onClick={() => generate.mutate()}>{generate.isPending ? "Creating…" : "Create link and passcode"}</Button>}
      </Panel>
      <Panel flush title="What they can see">
        <ul className="divide-y divide-border/70">
          {SECTIONS.map(([key, label]) => (
            <li key={key} className="flex items-center justify-between px-5 py-4 text-[15px] md:px-6"><span>{label}</span><Switch aria-label={label} checked={!!s[key]} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ [key]: v })} /></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Banks() {
  const { userId } = useAccount();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const data = useQuery({
    queryKey: ["ho", userId, "banks"],
    queryFn: async () => {
      const [banks, txns, closes] = await Promise.all([
        must(supabase.from("plaid_items").select("id, institution_name, last_synced_at").eq("owner_user_id", userId).order("created_at")),
        fetchAll<Txn>((a, b) => supabase.from("bank_transactions").select("id, name, merchant_name, amount, category, txn_date, is_write_off", { count: "exact" }).eq("owner_user_id", userId).order("txn_date", { ascending: false }).order("id").range(a, b)),
        must(supabase.from("month_closes").select("year, month").eq("owner_user_id", userId)),
      ]);
      return { banks: banks ?? [], txns, closed: new Set((closes ?? []).map((c) => `${c.year}-${String(c.month).padStart(2, "0")}`)) };
    },
  });
  const sync = useSave(() => callFunction<{ added?: number }>("plaid", { action: "sync" }), { onSuccess: (r) => toast.success(r.added ? `${r.added} new transactions` : "Everything's up to date") });
  const start = useSave(() => callFunction<{ link_token: string }>("plaid", { action: "create_link_token" }), { onSuccess: (r) => setLinkToken(r.link_token) });
  const disconnect = useSave((id: string) => callFunction("plaid", { action: "disconnect", id }), { success: "Bank disconnected" });
  const mark = useSave(({ id, value }: { id: string; value: boolean | null }) => callFunction("plaid", { action: "set_write_off", id, value }));
  const review = useSave(async ({ month, closed }: { month: string; closed: boolean }) => {
    const [year, m] = month.split("-").map(Number);
    if (closed) await must(supabase.from("month_closes").delete().eq("owner_user_id", userId).eq("year", year).eq("month", m));
    else await must(supabase.from("month_closes").insert({ owner_user_id: userId, year, month: m }));
  });
  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token, meta) => {
      setLinkToken(null);
      try {
        await callFunction("plaid", { action: "exchange_public_token", public_token, institution_name: meta.institution?.name });
        toast.success("Bank connected");
        await qc.invalidateQueries({ queryKey: ["ho", userId, "banks"] });
        sync.mutate();
      } catch (e) { toast.error(friendlyError(e)); }
    },
    onExit: () => setLinkToken(null),
  });
  useEffect(() => { if (linkToken && ready) open(); }, [linkToken, ready, open]);
  const months = useMemo(() => {
    const m = new Map<string, Txn[]>();
    for (const t of data.data?.txns ?? []) m.set(t.txn_date.slice(0, 7), [...(m.get(t.txn_date.slice(0, 7)) ?? []), t]);
    return [...m];
  }, [data.data]);
  if (data.isError) return <Panel><ErrorState error={data.error} retry={() => data.refetch()} /></Panel>;
  if (data.isPending) return <Panel flush><ListSkeleton /></Panel>;
  const { banks, closed } = data.data;
  const connect = <Button variant="ink" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? "Opening…" : "Connect a bank"}</Button>;
  if (!banks.length && !months.length) return <Panel><EmptyState title="No bank connected" body="Connect a bank to bring in transactions and mark the ones you can write off." action={connect} /></Panel>;
  return (
    <div className="grid max-w-4xl gap-6">
      <Panel flush title="Banks" action={<div className="flex gap-2"><Button variant="soft" disabled={sync.isPending || !banks.length} onClick={() => sync.mutate()}>{sync.isPending ? "Updating…" : "Get new transactions"}</Button>{connect}</div>}>
        <ul className="divide-y divide-border/70">{banks.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-4 px-5 py-4 md:px-6"><div><p className="text-[15px] font-medium">{b.institution_name || "Bank"}</p><p className="text-[13px] text-muted-foreground">{b.last_synced_at ? `Updated ${formatDate(b.last_synced_at)}` : "Not updated yet"}</p></div>
            <Button variant="danger" className="h-8 text-[13px]" onClick={async () => { if (await confirm({ title: `Disconnect ${b.institution_name || "this bank"}?`, body: "New transactions will stop coming in.", confirm: "Disconnect" })) disconnect.mutate(b.id); }}>Disconnect</Button></li>
        ))}</ul>
      </Panel>
      {months.length === 0 && <Panel><EmptyState title="No transactions yet" body="Get new transactions to start sorting them." /></Panel>}
      {months.map(([month, rows]) => {
        const isClosed = closed.has(month);
        return (
          <Panel key={month} flush title={formatMonth(month)} description={`${rows.filter((r) => r.is_write_off === null).length} left to review · ${formatMoney(sumMoney(rows.filter((r) => r.is_write_off).map((r) => Number(r.amount))))} in write-offs`}
            action={<Button variant={isClosed ? "quiet" : "soft"} className="h-8 text-[13px]" disabled={review.isPending} onClick={() => review.mutate({ month, closed: isClosed })}>{isClosed ? "Reviewed. Reopen" : "Mark reviewed"}</Button>}>
            <ul className="divide-y divide-border/70">{rows.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 md:px-6">
                <div className="min-w-0 flex-1 basis-44"><p className="truncate text-[15px] font-medium">{t.merchant_name || t.name}</p><p className="text-[13px] text-muted-foreground">{formatDate(t.txn_date)} · {(t.category || "Uncategorized").replace(/_/g, " ").toLowerCase()}</p></div>
                <span className="text-[15px] font-medium tabular-nums">{formatMoney(t.amount)}</span>
                <div className="flex gap-1.5">{([[true, "Write-off"], [false, "Personal"]] as const).map(([value, label]) => (
                  <button key={label} type="button" aria-pressed={t.is_write_off === value} disabled={mark.isPending} onClick={() => mark.mutate({ id: t.id, value: t.is_write_off === value ? null : value })} className={cn("h-8 rounded-md border px-3 text-[13px] transition-colors", t.is_write_off === value ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground")}>{label}</button>
                ))}</div>
              </li>))}</ul>
          </Panel>
        );
      })}
    </div>
  );
}
