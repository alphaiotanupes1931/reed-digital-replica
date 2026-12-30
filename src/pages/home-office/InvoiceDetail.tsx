import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { must, useAccount, useInvoices, useSave } from "@/hooks/use-home-office";
import { billedAmount, formatDate, formatMoney, invoiceBalance, invoiceStatus, parseDate, todayISO } from "@/lib/home-office";
import { copyText, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, PageHeader, Panel, StatusPill, useConfirm } from "@/components/home-office/ui";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { printInvoice, printReceipt } from "@/lib/printReceipt";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export default function InvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { userId, profile, displayName } = useAccount();
  const invoices = useInvoices();
  const invoice = invoices.data?.find((i) => i.id === id);
  const [paying, setPaying] = useState(false);
  const [paidOn, setPaidOn] = useState(todayISO());

  const update = useSave(({ patch }: { patch: TablesUpdate<"invoices">; message: string }) =>
    must(supabase.from("invoices").update(patch).eq("id", id!).eq("owner_user_id", userId).select("id").single()), { success: (v) => v.message, onSuccess: () => setPaying(false) });
  const remove = useSave(() => must(supabase.from("invoices").delete().eq("id", id!).eq("owner_user_id", userId).select("id").single()), {
    success: "Invoice deleted", onSuccess: () => navigate("/home-office/invoices", { replace: true }),
  });

  if (invoices.isError) return <Panel><ErrorState error={invoices.error} retry={() => invoices.refetch()} /></Panel>;
  if (invoices.isPending || (!invoice && invoices.isFetching)) return <Panel flush><ListSkeleton rows={6} /></Panel>;
  if (!invoice) return <Panel><EmptyState title="Invoice not found" body="It may have been deleted." action={<Button variant="ink" asChild><Link to="/home-office/invoices">All invoices</Link></Button>} /></Panel>;

  const status = invoiceStatus(invoice);
  const paid = status === "paid";
  const link = `${window.location.origin}/i/${invoice.share_token}`;
  const shareable = invoice.status !== "draft" && !invoice.deactivated && !invoice.hidden_from_client;
  const business = { name: profile?.business_name || displayName, email: profile?.business_email, phone: profile?.business_phone, address: profile?.business_address, logo_url: profile?.logo_url };
  const doc = { invoice, business, clientName: invoice.clients?.company_name, clientEmail: invoice.clients?.email, clientAddress: invoice.clients?.address };
  const print = (fn: typeof printInvoice) => { if (!fn(doc)) toast.error("Allow pop-ups for this site to print or save the PDF."); };
  const amount = formatMoney(billedAmount(invoice));
  const mail = `mailto:${encodeURIComponent(invoice.clients?.email ?? "")}?subject=${encodeURIComponent(`Invoice ${invoice.invoice_number} from ${business.name}`)}&body=${encodeURIComponent(
    `Hi ${invoice.clients?.owner_name || invoice.clients?.company_name || "there"},\n\nYour invoice for ${invoice.service} (${amount}${invoice.payment_plan === "monthly" ? " per month" : ""}) is ready. It's due ${formatDate(invoice.due_date)}.\n\nView it here: ${link}\n\nThank you,\n${displayName}\n${business.name}`)}`;
  const balance = invoiceBalance(invoice);

  return (
    <>
      <PageHeader back={{ to: "/home-office/invoices", label: "Invoices" }}
        title={<span className="flex flex-wrap items-center gap-3">{invoice.invoice_number}<StatusPill status={status} /></span>}
        description={<><Link to={`/home-office/clients/${invoice.client_id}`} className="underline-offset-4 hover:text-foreground hover:underline">{invoice.clients?.company_name}</Link> · {invoice.service}</>}
        actions={
          <>
            <Button variant="soft" asChild><Link to={`/home-office/invoices/${invoice.id}/edit`}>Edit</Link></Button>
            {invoice.status === "draft" ? (
              <Button variant="ink" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "sent" }, message: "Invoice marked as sent" })}>Mark as sent</Button>
            ) : !paid && <Button variant="ink" onClick={() => { setPaidOn(todayISO()); setPaying(true); }}>Mark as paid</Button>}
          </>
        } />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <InvoiceSheet {...doc} type="invoice" />
        <div className="grid gap-6">
          <Panel title="Payment">
            <p className="font-display text-2xl font-semibold tracking-tight tabular-nums">{paid ? amount : formatMoney(balance)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{paid ? `Paid ${formatDate(invoice.paid_at)}` : invoice.status === "draft" ? "Not sent yet" : invoice.deactivated ? "Archived, nothing due" : `Due ${formatDate(invoice.due_date)}`}</p>
            {invoice.deposit_required && !paid && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-4 text-sm">
                <span>Deposit {formatMoney(invoice.deposit_amount)} received</span>
                <Switch aria-label="Deposit received" checked={invoice.deposit_paid} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ patch: { deposit_paid: v }, message: v ? "Deposit recorded" : "Deposit cleared" })} />
              </div>
            )}
            <div className="mt-5 grid gap-2">
              <Button variant="soft" onClick={() => print(printInvoice)}>Print or save PDF</Button>
              {paid && <Button variant="soft" onClick={() => print(printReceipt)}>Print receipt</Button>}
              {paid && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "sent" }, message: "Marked as unpaid" })}>Mark as unpaid</Button>}
            </div>
          </Panel>
          <Panel title="Share" description={shareable ? "Anyone with this link can view this invoice, and only this one." : "Send the invoice and keep it visible to get a link."}>
            {shareable && (
              <div className="grid gap-2">
                <input readOnly aria-label="Invoice link" value={link} onFocus={(e) => e.target.select()} className={inputCls} />
                <Button variant="soft" onClick={async () => { if (await copyText(link)) toast.success("Link copied"); else toast.error("Select the link above and copy it."); }}>Copy link</Button>
                <Button variant="soft" asChild><a href={mail}>Write email</a></Button>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              <span>Visible to the client</span>
              <Switch aria-label="Visible to the client" checked={!invoice.hidden_from_client} disabled={update.isPending} onCheckedChange={(v) => update.mutate({ patch: { hidden_from_client: !v }, message: v ? "Visible to the client" : "Hidden from the client" })} />
            </div>
          </Panel>
          <Panel>
            <div className="-my-1 grid gap-1">
              <Button variant="quiet" className="justify-start" asChild><Link to={`/home-office/invoices/new?from=${invoice.id}`}>Duplicate</Link></Button>
              {!paid && (
                <Button variant="quiet" className="justify-start" disabled={update.isPending} onClick={() => update.mutate({ patch: { deactivated: !invoice.deactivated }, message: invoice.deactivated ? "Invoice restored" : "Invoice archived" })}>{invoice.deactivated ? "Restore" : "Archive"}</Button>
              )}
              <Button variant="danger" className="justify-start" disabled={remove.isPending} onClick={async () => {
                if (await confirm({ title: `Delete ${invoice.invoice_number}?`, body: paid ? "This can't be undone. Income already recorded in Taxes stays there." : "This can't be undone, and its link will stop working.", confirm: "Delete invoice" })) remove.mutate();
              }}>Delete</Button>
            </div>
          </Panel>
        </div>
      </div>
      <FormDialog open={paying} onOpenChange={setPaying} title="Mark as paid" description={`Record the payment of ${formatMoney(balance)} from ${invoice.clients?.company_name}.`}>
        <form className="mt-2 grid gap-5" onSubmit={(e) => {
          e.preventDefault();
          const when = paidOn === todayISO() ? new Date() : parseDate(paidOn);
          if (paidOn !== todayISO()) when.setHours(12);
          update.mutate({ patch: { status: "paid", paid_at: when.toISOString() }, message: "Payment recorded" });
        }}>
          <Field label="Paid on">{(p) => <input {...p} type="date" required max={todayISO()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={inputCls} />}</Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="quiet" onClick={() => setPaying(false)}>Cancel</Button>
            <Button type="submit" variant="ink" disabled={update.isPending || !paidOn}>{update.isPending ? "Saving…" : "Record payment"}</Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
