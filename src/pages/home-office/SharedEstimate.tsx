import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import InvoiceSheet from "@/components/home-office/InvoiceSheet";
import { PublicBrand, PublicMain, PublicState } from "@/components/home-office/PublicPage";
import { Button } from "@/components/ui/button";
import { BusinessDetails, printDocument } from "@/lib/printReceipt";
import { downloadDocument } from "@/lib/pdf";
import { formatDate, formatMoney, friendlyError } from "@/lib/home-office";
import { estimateDocument, EstimateLike, estimateState } from "@/lib/estimates";
import { LINK_KEY, usePublicPage } from "@/hooks/use-public-page";

interface Shared { business: BusinessDetails; client: { name: string; email: string; address: string | null }; estimate: EstimateLike & { responded_at: string | null } }

/** The page a client opens to look at a price and say yes or no. */
export default function SharedEstimate() {
  const { token = "" } = useParams();
  const [sure, setSure] = useState<"yes" | "no" | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["shared-estimate", token],
    enabled: LINK_KEY.test(token),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_shared_estimate", { p_token: token });
      if (error) throw error;
      return data as unknown as Shared | null;
    },
  });
  usePublicPage();
  if (!data) return <PublicState what="estimate" missing={!LINK_KEY.test(token) || data === null} error={isError && error} retry={() => refetch()} />;

  const { business, client, estimate } = data;
  const state = estimateState(estimate);
  const doc = { invoice: estimateDocument(estimate), business, clientName: client.name, clientEmail: client.email, clientAddress: client.address };
  const answer = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("answer_estimate", { p_token: token, p_accept: sure === "yes" });
    if (error) toast.error(friendlyError(error));
    await refetch();
    setSure(null);
    setBusy(false);
  };
  return (
    <PublicMain>
      <PublicBrand business={business} />
      <section className="mb-6 rounded-lg border-2 border-foreground bg-card p-6 md:p-7">
        {state === "sent" ? (
          <>
            <h1 className="text-xl font-medium">{business.name} can do this for</h1>
            <p className="mt-1 font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(estimate.price)}</p>
            <p className="mt-2 text-lg text-foreground/70">Good until {formatDate(estimate.valid_until)}</p>
            {sure ? (
              <div className="mt-5">
                <p className="text-lg">{sure === "yes" ? `You agree to pay ${formatMoney(estimate.price)} for ${estimate.service}. Is that right?` : "Are you sure you want to say no?"}</p>
                <div className="mt-4 flex flex-wrap gap-3"><Button variant="ink" disabled={busy} onClick={answer}>{busy ? "Sending…" : sure === "yes" ? "Yes, I agree" : "Yes, say no"}</Button><Button variant="soft" disabled={busy} onClick={() => setSure(null)}>Go back</Button></div>
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2"><Button variant="ink" className="h-16 text-xl" onClick={() => setSure("yes")}>Say yes</Button><Button variant="soft" className="h-16 text-xl" onClick={() => setSure("no")}>Say no</Button></div>
            )}
          </>
        ) : <h1 className="text-xl font-medium">{state === "declined" ? "You said no to this price." : state === "expired" ? `This price ran out on ${formatDate(estimate.valid_until)}. Ask ${business.name} for a new one.` : `You said yes. ${business.name} will be in touch.`}</h1>}
      </section>
      <div className="mb-5 flex flex-wrap justify-end gap-2">
        <Button variant="soft" onClick={() => downloadDocument(doc, "estimate").catch(() => toast.error("The file didn't save. Please try Print instead."))}>Download (PDF)</Button>
        <Button variant="soft" onClick={() => { if (!printDocument(doc, "estimate")) toast.error("Allow pop-ups for this site to print."); }}>Print</Button>
      </div>
      <InvoiceSheet {...doc} type="estimate" />
    </PublicMain>
  );
}
