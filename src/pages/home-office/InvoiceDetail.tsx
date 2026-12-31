import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { Invoice, must, useAccount, useInvoices, useSave, useSendEmail } from "@/hooks/use-home-office";
import { billedAmount, depositDue, formatDate, formatMoney, friendlyError, invoiceBalance, invoiceStatus, invoiceTotals, itemsOf, nextRepeat, paidSoFar, parseDate, todayISO } from "@/lib/home-office";
import { EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, More, PageHeader, Panel, Segmented, StatusPill, tickCls, useConfirm } from "@/components/home-office/ui";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { CopyLink } from "@/components/home-office/SendButtons";
import { printInvoice, printReceipt } from "@/lib/printReceipt";
import { downloadDocument } from "@/lib/pdf";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";

const POPUP = "Allow pop-ups for this site to print.";

export default function InvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { userId, profile, displayName } = useAccount();
  const invoices = useInvoices();
  const invoice = invoices.data?.find((i) => i.id === id);
  const [paying, setPaying] = useState(false);
  const [charging, setCharging] = useState(false);
  const email = useSendEmail();
  const parts = useQuery({
    queryKey: ["ho", userId, "invoice-payments", id], enabled: !!invoice && Number(invoice.amount_paid) > 0,
    queryFn: async () => (await must(supabase.from("invoice_payments").select("id, amount, paid_on").eq("invoice_id", id!).eq("owner_user_id", userId).order("paid_on").order("created_at"))) ?? [],
  });

  const update = useSave(({ patch }: { patch: TablesUpdate<"invoices">; message: string }) =>
    must(supabase.from("invoices").update(patch).eq("id", id!).eq("owner_user_id", userId).select("id").single()), { success: (v) => v.message });
  const undoPart = useSave((pid: string) => must(supabase.from("invoice_payments").delete().eq("id", pid).eq("owner_user_id", userId).select("id").single()), { success: "Payment removed" });
  const remove = useSave(() => must(supabase.from("invoices").delete().eq("id", id!).eq("owner_user_id", userId).select("id").single()), {
    success: "Invoice deleted", onSuccess: () => navigate("/home-office/invoices", { replace: true }),
  });
  const pdf = useSave(async (type: "invoice" | "receipt") => { if (!(await downloadDocument(doc, type))) throw new Error(POPUP); });

  if (invoices.isError) return <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel>;
  if (invoices.isPending || (!invoice && invoices.isFetching)) return <Panel flush><ListSkeleton rows={6} /></Panel>;
  if (!invoice) return <Panel><EmptyState title="Invoice not found" body="It may have been deleted." action={<Button variant="ink" asChild><Link to="/home-office/invoices">All invoices</Link></Button>} /></Panel>;

  const status = invoiceStatus(invoice);
  const paid = status === "paid", draft = invoice.status === "draft";
  const link = `${window.location.origin}/i/${invoice.share_token}`;
  const sendable = !invoice.deactivated && !invoice.hidden_from_client;
  const business = { name: profile?.business_name || displayName, email: profile?.business_email, phone: profile?.business_phone, address: profile?.business_address, logo_url: profile?.logo_url };
  const doc = { invoice, business, clientName: invoice.clients?.company_name, clientEmail: invoice.clients?.email, clientAddress: invoice.clients?.address };
  const print = (fn: typeof printInvoice) => { if (!fn(doc)) toast.error(POPUP); };
  const monthly = invoice.payment_plan === "monthly";
  const total = formatMoney(billedAmount(invoice));
  const balance = invoiceBalance(invoice);
  const before = paidSoFar(invoice);
  const markSent = () => draft ? update.mutateAsync({ patch: { status: "sent" }, message: "Marked as sent" }) : Promise.resolve();
  const mail = `mailto:${encodeURIComponent(invoice.clients?.email ?? "")}?subject=${encodeURIComponent(`Invoice ${invoice.invoice_number} from ${business.name}`)}&body=${encodeURIComponent(
    `Hi ${invoice.clients?.owner_name || invoice.clients?.company_name || "there"},\n\nYour invoice for ${invoice.service} (${total}${monthly ? " per month" : ""}) is ready. It's due ${formatDate(invoice.due_date)}.\n\nSee it here: ${link}\n\nThank you,\n${displayName}\n${business.name}`)}`;
  const send = (kind: "invoice" | "reminder" | "receipt") => email.mutate({ kind, id: invoice.id });
  const reminded = invoice.last_reminder_at;

  return (
    <>
      <PageHeader back={{ to: "/home-office/invoices", label: "Invoices" }}
        title={<span className="flex flex-wrap items-center gap-3">{invoice.invoice_number}<StatusPill status={status} /></span>}
        description={<>{invoice.clients?.removed_at ? invoice.clients.company_name : <Link to={`/home-office/clients/${invoice.client_id}`} className="underline underline-offset-4">{invoice.clients?.company_name}</Link>} · {invoice.service}</>}
        actions={
          <>
            <Button variant="soft" asChild><Link to={`/home-office/invoices/${invoice.id}/edit`}>Change</Link></Button>
            {!paid && !draft && !invoice.deactivated && <Button variant="ink" onClick={() => setPaying(true)}>They paid me</Button>}
          </>
        } />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 min-w-0 lg:order-none"><InvoiceSheet {...doc} type="invoice" /></div>
        <div className="grid gap-6">
          <Panel title={paid ? "Paid" : draft ? "Send it to your client" : invoice.deactivated ? "Put away" : "They owe you"}>
            {!draft && <p className="font-display text-3xl font-medium tracking-tight tabular-nums">{paid ? total : formatMoney(balance)}</p>}
            {!draft && <p className="mt-2 text-base text-foreground/70">{paid ? `Paid ${formatDate(invoice.paid_at)}` : invoice.deactivated ? "Nothing is due" : `${status === "overdue" ? "Late. It was due" : "Due"} ${formatDate(invoice.due_date)}`}</p>}
            {before > 0 && !paid && <p className="mt-1 text-base text-foreground/70">{formatMoney(before)} of {total} is already paid.</p>}
            <div className={draft ? "grid gap-3" : "mt-5 grid gap-3"}>
              {sendable && draft && <Button variant="ink" disabled={email.isPending} onClick={() => send("invoice")}>{email.isPending ? "Sending…" : "Email it to my client"}</Button>}
              {sendable && !draft && !paid && <Button variant="ink" disabled={email.isPending} onClick={() => send("reminder")}>{email.isPending ? "Sending…" : "Send a reminder"}</Button>}
              {sendable && paid && <Button variant="ink" disabled={email.isPending} onClick={() => send("receipt")}>{email.isPending ? "Sending…" : "Email a receipt"}</Button>}
              {reminded && !paid && <p className="text-base text-foreground/70">Last reminder: {formatDate(reminded)}</p>}
              {sendable && <CopyLink link={link} before={markSent} />}
              {!sendable && <p className="text-base">Your client can't see this one right now.</p>}
              {status === "overdue" && !monthly && <Button variant="soft" onClick={() => setCharging(true)}>Add a late fee</Button>}
              <Button variant="soft" disabled={pdf.isPending} onClick={() => pdf.mutate(paid ? "receipt" : "invoice")}>{pdf.isPending ? "Making it…" : paid ? "Download the receipt (PDF)" : "Download (PDF)"}</Button>
              <Button variant="soft" onClick={() => print(paid ? printReceipt : printInvoice)}>{paid ? "Print the receipt" : "Print"}</Button>
            </div>
          </Panel>
          {invoice.repeat_monthly && (
            <Panel title="Every month">
              <p className="text-base">We make the next one on {formatDate(nextRepeat(invoice), { month: "long", day: "numeric" })}. It waits here until you send it.</p>
              <Button variant="soft" className="mt-4 w-full" disabled={update.isPending} onClick={() => update.mutate({ patch: { repeat_monthly: false, repeat_day: null }, message: "It won't repeat any more" })}>Stop repeating</Button>
            </Panel>
          )}
          {!paid && (invoice.deposit_required || !!parts.data?.length) && (
            <Panel title="Money paid so far">
              {invoice.deposit_required && (depositDue(invoice) > 0 || invoice.deposit_paid) && (
                <label className="flex min-h-12 items-center gap-3 text-base">
                  <Checkbox className={tickCls} checked={invoice.deposit_paid} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ patch: { deposit_paid: v === true }, message: v ? "Deposit saved" : "Deposit taken off" })} />
                  Deposit of {formatMoney(invoice.deposit_amount)} is paid
                </label>
              )}
              {parts.isError && <p role="alert" className="text-base text-destructive">{friendlyError(parts.error)}</p>}
              <ul>
                {parts.data?.map((p) => (
                  <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 text-base">
                    <span><span className="font-medium tabular-nums">{formatMoney(p.amount)}</span> on {formatDate(p.paid_on)}</span>
                    <Button variant="quiet" className="px-2" disabled={undoPart.isPending} aria-label={`Remove payment of ${formatMoney(p.amount)}`} onClick={async () => { if (await confirm({ title: "Remove this payment?", body: `The ${formatMoney(p.amount)} will count as not paid again.`, confirm: "Yes, remove it" })) undoPart.mutate(p.id); }}>Remove</Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel>
            <More label="More things you can do">
              <div className="grid gap-2">
                {sendable && !draft && !paid && <Button variant="quiet" disabled={email.isPending} onClick={() => send("invoice")}>Email the invoice again</Button>}
                {sendable && !draft && !paid && <Button variant="quiet" asChild><a href={mail}>Write the email myself</a></Button>}
                {draft && <Button variant="quiet" disabled={update.isPending} onClick={() => markSent()}>I already sent it</Button>}
                <Button variant="quiet" asChild><Link to={`/home-office/invoices/new?from=${invoice.id}`}>Make a copy of this invoice</Link></Button>
                {paid && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "sent" }, message: "Marked as not paid" })}>It isn't paid after all</Button>}
                {!paid && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { deactivated: !invoice.deactivated }, message: invoice.deactivated ? "Invoice is back" : "Invoice put away" })}>{invoice.deactivated ? "Bring back this invoice" : "Put this invoice away"}</Button>}
                <label className="flex min-h-12 items-center justify-between gap-3 px-5 text-base">My client can see this<Switch checked={!invoice.hidden_from_client} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ patch: { hidden_from_client: !v }, message: v ? "Your client can see this" : "Hidden from your client" })} /></label>
                <Button variant="danger" disabled={remove.isPending} onClick={async () => {
                  if (await confirm({ title: `Delete ${invoice.invoice_number}?`, body: `${paid ? "You can't get it back. The money stays in your Taxes." : "You can't get it back, and the link you sent will stop working."}${invoice.repeat_monthly ? " It will also stop repeating every month." : ""}`, confirm: "Yes, delete it" })) remove.mutate();
                }}>Delete this invoice</Button>
              </div>
            </More>
          </Panel>
        </div>
      </div>
      {paying && <PaidDialog invoice={invoice} balance={balance} canEmail={sendable && !invoice.clients?.removed_at} onClose={() => setPaying(false)} onReceipt={() => send("receipt")} />}
      {charging && <LateFee invoice={invoice} onClose={() => setCharging(false)} />}
    </>
  );
}

function PaidDialog({ invoice, balance, canEmail, onClose, onReceipt }: { invoice: Invoice; balance: number; canEmail: boolean; onClose: () => void; onReceipt: () => void }) {
  const { userId } = useAccount();
  const [all, setAll] = useState(true);
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(todayISO());
  const [receipt, setReceipt] = useState(canEmail);
  const [error, setError] = useState<{ amount?: string; day?: string }>({});
  const canPart = invoice.payment_plan !== "monthly";
  const save = useSave(async () => {
    if (!all) return must(supabase.from("invoice_payments").insert({ owner_user_id: userId, invoice_id: invoice.id, amount: Number(amount), paid_on: day }));
    const when = day === todayISO() ? new Date() : parseDate(day);
    if (day !== todayISO()) when.setHours(12);
    return must(supabase.from("invoices").update({ status: "paid", paid_at: when.toISOString() }).eq("id", invoice.id).eq("owner_user_id", userId).select("id").single());
  }, { success: "Payment saved", onSuccess: () => { onClose(); if (all && receipt) onReceipt(); } });
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="They paid me" description={`${invoice.clients?.company_name} owes ${formatMoney(balance)}.`}>
      <form noValidate className="mt-2 grid gap-5" onSubmit={(e) => {
        e.preventDefault();
        if (!all && !(Number(amount) > 0)) return setError({ amount: "Please type how much they paid." });
        if (!all && Number(amount) >= balance) return setError({ amount: "That is everything they owe. Press “All of it” instead." });
        if (!day || day > todayISO()) return setError({ day: "Please choose today or an earlier day." });
        setError({});
        save.mutate();
      }}>
        {canPart && <Segmented label="All or part" value={all ? "all" : "part"} onChange={(v) => { setAll(v === "all"); setError({}); }} options={[{ value: "all", label: "All of it" }, { value: "part", label: "Part of it" }]} />}
        {!all && <Field label="How much did they pay?" error={error.amount}>{(p) => <input {...p} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />}</Field>}
        <Field label="What day did they pay?" error={error.day}>{(p) => <input {...p} type="date" max={todayISO()} value={day} onChange={(e) => setDay(e.target.value)} className={inputCls} />}</Field>
        {all && canEmail && <label className="flex min-h-12 items-center gap-3 text-base"><Checkbox className={tickCls} checked={receipt} onCheckedChange={(v) => setReceipt(v === true)} />Email them a receipt</label>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save payment"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}

/** A late fee is one more line on the invoice, so every total and the card payment follow by themselves. */
function LateFee({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { userId } = useAccount();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const items = [...itemsOf(invoice), { description: "Late fee", quantity: 1, unit_price: Number(amount || 0) }];
  const total = invoiceTotals(items, Number(invoice.discount), Number(invoice.tax_rate)).total;
  const save = useSave(() => must(supabase.from("invoices").update({ line_items: items as never, price: total }).eq("id", invoice.id).eq("owner_user_id", userId).select("id").single()), { success: "Late fee added", onSuccess: onClose });
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Add a late fee" description="Only add one if you told your client about it before they agreed to the work.">
      <form noValidate className="mt-2 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (!(Number(amount) > 0)) return setError("Please type an amount."); save.mutate(); }}>
        <Field label="How much is the late fee?" error={error} hint={Number(amount) > 0 ? `The new total will be ${formatMoney(total)}.` : undefined}>{(p) => <input {...p} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} className={inputCls} />}</Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={onClose}>Cancel</Button><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Add the fee"}</Button></div>
      </form>
    </FormDialog>
  );
}
