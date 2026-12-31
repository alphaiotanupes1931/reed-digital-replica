import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { ErrorState, StatusPill } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BusinessDetails, DocumentInvoice, printInvoice, printReceipt } from "@/lib/printReceipt";
import { invoiceBalance, invoiceStatus } from "@/lib/home-office";

interface Shared {
  business: BusinessDetails & { zelle_handle: string | null; cashapp_handle: string | null; pays_in_portal: boolean };
  client: { name: string; email: string; address: string | null };
  invoice: DocumentInvoice;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The page a client opens from an invoice link. No sign-in; the long random link is the key. */
export default function SharedInvoice() {
  const { token = "" } = useParams();
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["shared-invoice", token],
    enabled: UUID.test(token),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_shared_invoice", { p_token: token });
      if (error) throw error;
      return data as unknown as Shared | null;
    },
  });
  useEffect(() => {
    document.body.classList.add("home-office-shell");
    const robots = document.querySelector('meta[name="robots"]');
    const [title, was] = [document.title, robots?.getAttribute("content")];
    robots?.setAttribute("content", "noindex");
    document.title = "Invoice";
    return () => { document.body.classList.remove("home-office-shell"); document.title = title; if (was) robots?.setAttribute("content", was); };
  }, []);
  useEffect(() => { if (data) document.title = `Invoice ${data.invoice.invoice_number ?? ""} | ${data.business.name}`; }, [data]);

  if (!UUID.test(token) || data === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <h1 className="text-2xl font-semibold">This invoice isn't available</h1>
        <p className="mt-2 max-w-sm text-muted-foreground">The link may be incomplete, or the invoice may have been withdrawn. Ask the sender for a new link.</p>
      </main>
    );
  }
  if (isError) return <main className="min-h-screen bg-background pt-24"><ErrorState error={error} retry={() => refetch()} /></main>;
  if (isPending) return <main role="status" aria-label="Loading invoice" className="min-h-screen bg-background px-4 py-10"><Skeleton className="mx-auto h-[70vh] max-w-3xl rounded-lg" /></main>;

  const { business, client, invoice } = data;
  const doc = { invoice, business, clientName: client.name, clientEmail: client.email, clientAddress: client.address };
  const paid = invoice.status === "paid";
  const print = () => { if (!(paid ? printReceipt(doc) : printInvoice(doc))) toast.error("Allow pop-ups for this site to print or save the PDF."); };
  return (
    <main className="min-h-screen bg-background px-4 py-8 md:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <StatusPill status={invoiceStatus(invoice)} />
          <div className="flex gap-2">
            <Button variant="soft" onClick={print}>Print or save PDF</Button>
            {!paid && business.pays_in_portal && <Button variant="ink" asChild><Link to="/portal">Pay invoice</Link></Button>}
          </div>
        </div>
        <InvoiceSheet {...doc} type={paid ? "receipt" : "invoice"} />
        {invoiceBalance(invoice) > 0 && !business.pays_in_portal && (business.zelle_handle || business.cashapp_handle) && (
          <div className="mt-5 rounded-lg border border-border bg-card p-6 text-[15px]">
            <h2 className="mb-2 text-[17px]">How to pay</h2>
            {business.zelle_handle && <p>Zelle: <span className="font-medium">{business.zelle_handle}</span></p>}
            {business.cashapp_handle && <p>Cash App: <span className="font-medium">{business.cashapp_handle}</span></p>}
          </div>
        )}
      </div>
    </main>
  );
}
