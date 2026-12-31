import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { PublicBrand, PublicMain, PublicState } from "@/components/home-office/PublicPage";
import { StatusPill } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { BusinessDetails, DocumentInvoice, printInvoice, printReceipt } from "@/lib/printReceipt";
import { downloadDocument } from "@/lib/pdf";
import { depositDue, formatDate, formatMoney, invoiceBalance, invoiceStatus, processingFee, round2 } from "@/lib/home-office";
import { cn } from "@/lib/utils";
import { LINK_KEY, usePublicPage } from "@/hooks/use-public-page";

interface Shared {
  business: BusinessDetails & { zelle_handle: string | null; cashapp_handle: string | null; pays_in_portal: boolean };
  client: { name: string; email: string; address: string | null };
  invoice: DocumentInvoice;
}

/** The page a client opens from an invoice link. No sign-in; the long random link is the key. */
export default function SharedInvoice() {
  const { token = "" } = useParams();
  const [paying, setPaying] = useState(false);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["shared-invoice", token],
    enabled: LINK_KEY.test(token),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_shared_invoice", { p_token: token });
      if (error) throw error;
      return data as unknown as Shared | null;
    },
  });
  usePublicPage();
  if (!data) return <PublicState what="invoice" missing={!LINK_KEY.test(token) || data === null} error={isError && error} retry={() => refetch()} />;

  const { business, client, invoice } = data;
  const doc = { invoice, business, clientName: client.name, clientEmail: client.email, clientAddress: client.address };
  const paid = invoice.status === "paid";
  const type = paid ? "receipt" : "invoice";
  const monthly = invoice.payment_plan === "monthly";
  const left = invoiceBalance(invoice), first = depositDue(invoice);
  const now = first || left;
  const due = (first && invoice.deposit_due_date) || invoice.due_date;
  const late = invoiceStatus(invoice) === "overdue";
  const methods = (invoice.payment_method ?? "").split(",").map((m) => m.trim());
  const card = business.pays_in_portal && methods.includes("stripe") && left > 0;
  const zelle = methods.includes("zelle") && business.zelle_handle, cashapp = methods.includes("cashapp") && business.cashapp_handle, cash = methods.includes("cash");
  // Opens the same card checkout the client portal uses.
  const pay = async () => {
    setPaying(true);
    const { data: res, error: failed } = await supabase.functions.invoke("create-checkout", { body: { invoice_id: invoice.id, ...(monthly ? { pay_monthly_plan: true } : { pay_deposit: first > 0, payment_type: "one_time" }) } });
    if (res?.url) return void (window.location.href = res.url);
    console.error("Card page didn't open:", failed ?? res);
    toast.error("The card page didn't open. Please try again in a moment.");
    setPaying(false);
  };
  const blocked = () => toast.error("Allow pop-ups for this site to print.");
  return (
    <PublicMain>
      <PublicBrand business={business} />
      {left > 0 ? (
        <section className="mb-6 rounded-lg border-2 border-foreground bg-card p-6 md:p-7">
          <h1 className="text-xl font-medium">{first ? `First payment to ${business.name}` : `To pay ${business.name}`}</h1>
          <p className="mt-1 font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(now)}{monthly && <span className="text-lg font-normal"> each month</span>}</p>
          {due && <p className={cn("mt-2 text-lg", late ? "font-medium text-destructive" : "text-foreground/70")}>{late ? "Late. It was due" : "Due"} {formatDate(due)}</p>}
          {card && (
            <div className="mt-5">
              <Button variant="ink" className="h-16 w-full text-xl" disabled={paying} onClick={pay}>{paying ? "Opening…" : `Pay by card, ${formatMoney(round2(now + processingFee(now)))}${monthly ? " a month" : ""}`}</Button>
              <p className="mt-2 text-base text-foreground/70">This includes a {formatMoney(processingFee(now))} card fee.</p>
            </div>
          )}
          {(zelle || cashapp || cash) && (
            <div className="mt-5 space-y-2 text-lg">
              <p className="font-medium">{card ? "Or pay another way, with no fee:" : "How to pay:"}</p>
              {zelle && <p>Zelle: send it to <span className="break-words font-medium">{business.zelle_handle}</span></p>}
              {cashapp && <p>Cash App: send it to <span className="break-words font-medium">{business.cashapp_handle}</span></p>}
              {cash && <p>Cash or check: give it to {business.name}</p>}
            </div>
          )}
          {!(card || zelle || cashapp || cash) && <p className="mt-5 text-lg">Ask {business.name} how they would like to be paid.</p>}
        </section>
      ) : <h1 className="mb-6 text-2xl font-medium tracking-tight md:text-3xl">{paid ? "This is paid. Thank you." : `Invoice from ${business.name}`}</h1>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <StatusPill status={invoiceStatus(invoice)} />
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => downloadDocument(doc, type).then((ok) => ok || blocked()).catch(() => toast.error("The file didn't save. Please try Print instead."))}>Download (PDF)</Button>
          <Button variant="soft" onClick={() => { if (!(paid ? printReceipt(doc) : printInvoice(doc))) blocked(); }}>Print</Button>
        </div>
      </div>
      <InvoiceSheet {...doc} type={type} />
    </PublicMain>
  );
}
