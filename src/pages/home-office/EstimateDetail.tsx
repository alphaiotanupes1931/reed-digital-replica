import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { must, useAccount, useEstimates, useSave, useSendEmail } from "@/hooks/use-home-office";
import { formatDate, formatMoney, takesCards, todayISO } from "@/lib/home-office";
import { estimateDocument, estimateState } from "@/lib/estimates";
import { EmptyState, ErrorState, EstimatePill, ListSkeleton, More, PageHeader, Panel, useConfirm } from "@/components/home-office/ui";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { CopyLink } from "@/components/home-office/SendButtons";
import { printDocument } from "@/lib/printReceipt";
import { downloadDocument } from "@/lib/pdf";
import { Button } from "@/components/ui/button";

const LIST = "/home-office/invoices?view=estimates";

export default function EstimateDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { userId, profile, displayName } = useAccount();
  const estimates = useEstimates();
  const e = estimates.data?.find((x) => x.id === id);
  const email = useSendEmail();
  const update = useSave(({ patch }: { patch: TablesUpdate<"estimates">; message: string }) => must(supabase.from("estimates").update(patch).eq("id", id!).eq("owner_user_id", userId).select("id").single()), { success: (v) => v.message });
  const remove = useSave(() => must(supabase.from("estimates").delete().eq("id", id!).eq("owner_user_id", userId).select("id").single()), { success: "Estimate deleted", onSuccess: () => navigate(LIST, { replace: true }) });
  const convert = useSave(() => {
    const own = (profile?.payment_methods ?? []).filter((m) => m === "zelle" || m === "cashapp");
    const methods = takesCards(profile?.business_name) ? ["stripe", ...own] : own;
    return must(supabase.rpc("estimate_to_invoice", { _id: id!, _today: todayISO(), _methods: methods.join(",") || "cash" }));
  }, { success: "Your invoice is ready to send", onSuccess: (invoiceId) => navigate(`/home-office/invoices/${invoiceId}`) });
  const pdf = useSave(async () => { if (!(await downloadDocument(doc, "estimate"))) throw new Error("Allow pop-ups for this site to print."); });

  if (estimates.isError) return <Panel><ErrorState error={estimates.error} retry={() => estimates.refetch()} /></Panel>;
  if (estimates.isPending || (!e && estimates.isFetching)) return <Panel flush><ListSkeleton rows={6} /></Panel>;
  if (!e) return <Panel><EmptyState title="Estimate not found" body="It may have been deleted." action={<Button variant="ink" asChild><Link to={LIST}>All estimates</Link></Button>} /></Panel>;

  const state = estimateState(e);
  const open = state === "draft" || state === "sent" || state === "expired";
  const business = { name: profile?.business_name || displayName, email: profile?.business_email, phone: profile?.business_phone, address: profile?.business_address, logo_url: profile?.logo_url };
  const doc = { invoice: estimateDocument(e), business, clientName: e.clients?.company_name, clientEmail: e.clients?.email, clientAddress: e.clients?.address };
  return (
    <>
      <PageHeader back={{ to: LIST, label: "Estimates" }} title={<span className="flex flex-wrap items-center gap-3">{e.estimate_number}<EstimatePill state={state} /></span>}
        description={<>{e.clients?.company_name} · {e.service}</>}
        actions={!e.invoice_id && <Button variant="soft" asChild><Link to={`/home-office/estimates/${e.id}/edit`}>Change</Link></Button>} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 min-w-0 lg:order-none"><InvoiceSheet {...doc} type="estimate" /></div>
        <div className="grid gap-6">
          <Panel title={state === "draft" ? "Send it to your client" : state === "accepted" ? "They said yes" : state === "invoiced" ? "This is now an invoice" : state === "declined" ? "They said no" : state === "expired" ? "The price ran out" : "Waiting for their answer"}
            description={state === "accepted" ? "Turn it into an invoice. You don't have to type anything again." : e.responded_at && state === "declined" ? `They answered on ${formatDate(e.responded_at)}.` : undefined}>
            <div className="grid gap-3">
              {e.invoice_id ? <Button variant="ink" asChild><Link to={`/home-office/invoices/${e.invoice_id}`}>Open the invoice</Link></Button> : (
                <>
                  {state === "expired" && <p className="text-base">It was good until {formatDate(e.valid_until)}. Press Change to pick a new date.</p>}
                  {(state === "draft" || state === "sent") && <Button variant="ink" disabled={email.isPending} onClick={() => email.mutate({ kind: "estimate", id: e.id })}>{email.isPending ? "Sending…" : state === "draft" ? "Email it to my client" : "Email it again"}</Button>}
                  {(state === "draft" || state === "sent") && <CopyLink link={`${window.location.origin}/e/${e.share_token}`} before={() => (state === "draft" ? update.mutateAsync({ patch: { status: "sent" }, message: "Marked as sent" }) : Promise.resolve())} />}
                  <Button variant={state === "accepted" ? "ink" : "soft"} disabled={convert.isPending} onClick={() => convert.mutate()}>{convert.isPending ? "Making it…" : "Turn it into an invoice"}</Button>
                </>
              )}
              <Button variant="soft" disabled={pdf.isPending} onClick={() => pdf.mutate()}>{pdf.isPending ? "Making it…" : "Download (PDF)"}</Button>
              <Button variant="soft" onClick={() => { if (!printDocument(doc, "estimate")) toast.error("Allow pop-ups for this site to print."); }}>Print</Button>
            </div>
          </Panel>
          <Panel>
            <More label="More things you can do">
              <div className="grid gap-2">
                {open && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "accepted", responded_at: new Date().toISOString() }, message: "Saved as yes" })}>They told me yes</Button>}
                {open && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "declined", responded_at: new Date().toISOString() }, message: "Saved as no" })}>They told me no</Button>}
                {(state === "accepted" || state === "declined") && <Button variant="quiet" disabled={update.isPending} onClick={() => update.mutate({ patch: { status: "sent", responded_at: null }, message: "Waiting for their answer again" })}>Ask them again</Button>}
                <Button variant="quiet" asChild><Link to={`/home-office/estimates/new?from=${e.id}`}>Make a copy of this estimate</Link></Button>
                <Button variant="danger" disabled={remove.isPending} onClick={async () => { if (await confirm({ title: `Delete ${e.estimate_number}?`, body: `You can't get it back.${e.invoice_id ? " The invoice made from it stays." : ` The price was ${formatMoney(e.price)}.`}`, confirm: "Yes, delete it" })) remove.mutate(); }}>Delete this estimate</Button>
              </div>
            </More>
          </Panel>
        </div>
      </div>
    </>
  );
}
