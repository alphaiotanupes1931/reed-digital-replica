import { FormEvent, ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AuthHeader, AuthHeading, AuthNote, authButton, useStillPage } from "@/components/home-office/AuthLayout";
import { EmptyState, Field, inputCls, Panel, Segmented, StatusPill } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { BusinessDetails, printInvoice, printReceipt } from "@/lib/printReceipt";
import { depositDue, formatDate, formatMoney, friendlyError, invoiceBalance, invoiceStatus, isEmail, itemsOf, lineTotal, paidSoFar, processingFee, round2 } from "@/lib/home-office";
import { cn } from "@/lib/utils";

interface Invoice {
  id: string;
  invoice_number?: string | null;
  line_items?: unknown;
  discount?: number | null;
  tax_rate?: number | null;
  issue_date?: string | null;
  paid_at?: string | null;
  service: string;
  price: number;
  due_date: string;
  status:"draft" |"approved" |"sent" |"paid";
  deposit_required: boolean;
  deposit_amount: number | null;
  deposit_due_date: string | null;
  deposit_paid: boolean;
  amount_paid?: number | null;
  created_at: string;
  message: string | null;
  deliverables: { label: string; url: string }[] | null;
  payment_method?:"stripe" |"zelle" | string | null;
  payment_plan?:"one_time" |"monthly" | string | null;
  plan_start_date?: string | null;
  plan_end_date?: string | null;
  plan_months?: number | null;
  plan_monthly_amount?: number | null;
}

interface CardProps {
  invoice: Invoice;
  client: { name: string; email: string; address: string | null };
  business: BusinessDetails | null;
  onPay: (inv: Invoice, deposit: boolean) => void;
  onPayMonthly: (inv: Invoice) => void;
  payingId: string | null;
  zelleHandle?: string | null;
  bizMethods?: string[] | null;
}

/** One invoice: what is owed and when, how to pay it, then what it was for. */
function InvoiceCard({ invoice, client, business, ...pay }: CardProps) {
  const paid = invoice.status === "paid";
  const monthly = invoice.payment_plan === "monthly";
  const deposit = depositDue(invoice);
  const each = invoice.plan_monthly_amount || invoice.price;
  const now = deposit || (monthly ? each : invoiceBalance(invoice));
  const late = invoiceStatus(invoice) === "overdue";
  const due = (deposit && invoice.deposit_due_date) || invoice.due_date;
  const doc = { invoice, clientName: client.name, clientEmail: client.email, clientAddress: client.address, business };
  const print = (run: typeof printInvoice) => { if (!run(doc)) toast.error("Allow pop-ups for this site to print."); };
  const items = Array.isArray(invoice.line_items) && invoice.line_items.length > 0 ? itemsOf(invoice) : [];
  return (
    <article className={cn("rounded-lg border bg-card", paid ? "border-border" : "border-2 border-foreground")}>
      <div className="p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-xl font-medium">{invoice.service}</h2>
            <p className="mt-1 text-base text-foreground/70">{invoice.invoice_number ? `Invoice ${invoice.invoice_number}` : "Invoice"}{business?.name ? ` from ${business.name}` : ""}</p>
          </div>
          <StatusPill status={invoiceStatus(invoice)} />
        </div>
        <p className="mt-6 text-lg">{paid ? "You paid" : deposit ? "First payment" : "To pay"}</p>
        <p className="font-display text-4xl font-medium tracking-tight tabular-nums">{formatMoney(paid ? invoice.price : now)}{monthly && !deposit && <span className="text-lg font-normal"> each month</span>}</p>
        {paid ? invoice.paid_at && <p className="mt-2 text-lg text-foreground/70">on {formatDate(invoice.paid_at)}</p>
          : <p className={cn("mt-2 text-lg", late ? "font-medium text-destructive" : "text-foreground/70")}>{late ? "Late. It was due" : "Due"} {formatDate(due)}</p>}
        {!paid && <Ways invoice={invoice} deposit={deposit} now={now} monthly={monthly && !deposit} {...pay} />}
      </div>

      <dl className="border-t border-border px-6 py-5 text-lg md:px-8">
        {items.map((item, i) => <Line key={i} label={`${item.description}${item.quantity !== 1 ? ` × ${item.quantity}` : ""}`}>{formatMoney(lineTotal(item))}</Line>)}
        <Line strong label={monthly ? "Total each month" : "Total"}>{formatMoney(monthly ? each : invoice.price)}</Line>
        {!paid && paidSoFar(invoice) > 0 && <><Line label="Already paid">{formatMoney(paidSoFar(invoice))}</Line><Line strong label="Left to pay">{formatMoney(invoiceBalance(invoice))}</Line></>}
      </dl>
      <div className="flex flex-wrap gap-2 border-t border-border px-6 py-5 md:px-8">
        <Button variant="soft" onClick={() => print(printInvoice)}>Print invoice</Button>
        {paid && <Button variant="soft" onClick={() => print(printReceipt)}>Print receipt</Button>}
      </div>
    </article>
  );
}
const Line = ({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) => (
  <div className={cn("flex justify-between gap-4 py-1.5", strong && "font-medium")}><dt className="min-w-0 break-words">{label}</dt><dd className="shrink-0 tabular-nums">{children}</dd></div>
);

/** The ways to pay. The amounts match what the card page charges. */
function Ways({ invoice, deposit, now, monthly, onPay, onPayMonthly, payingId, zelleHandle, bizMethods }: Omit<CardProps, "client" | "business"> & { deposit: number; now: number; monthly: boolean }) {
  // The business's current choices win, so changing them applies to every invoice.
  const methods = (bizMethods?.length ? bizMethods : (invoice.payment_method || "stripe").split(",")).map((m) => m.trim().toLowerCase());
  // A first payment is always taken by card.
  const card = deposit > 0 || methods.includes("stripe");
  const zelle = !deposit && methods.includes("zelle") && zelleHandle?.trim();
  const busy = payingId === invoice.id + (monthly ? "-monthly" : deposit ? "-dep" : "-once");
  const fee = processingFee(now);
  return (
    <div className="mt-6">
      {card && (
        <>
          <Button variant="ink" className="h-auto min-h-16 w-full whitespace-normal py-3 text-lg sm:text-xl" disabled={!!payingId} onClick={() => (monthly ? onPayMonthly(invoice) : onPay(invoice, deposit > 0))}>
            {busy ? "Opening…" : `Pay by card, ${formatMoney(round2(now + fee))}${monthly ? " a month" : ""}`}
          </Button>
          <p className="mt-2 text-base text-foreground/70">This includes a {formatMoney(fee)} card fee.{monthly && ` Your card is charged by itself every month.${invoice.plan_months ? ` This plan is for ${invoice.plan_months} payments.` : " It goes on until you cancel."}`}</p>
        </>
      )}
      {zelle && (
        <div className="mt-5 text-lg">
          <p className="font-medium">{card ? "Or pay with Zelle, with no fee:" : "Pay with Zelle:"}</p>
          <p className="mt-1">Send {formatMoney(now)} to <span className="break-words font-medium">{zelle}</span></p>
          {monthly && <p className="mt-1 text-base text-foreground/70">With Zelle, you need to send it yourself each month.</p>}
        </div>
      )}
      {!card && !zelle && <p className="text-lg">Please ask us how to pay this one.</p>}
    </div>
  );
}

const SIGNATURE = { fontFamily: "'Dancing Script','Brush Script MT',cursive" };

const InvoicePortal = () => {
  const [email, setEmail] = useState(() => localStorage.getItem("portal-email") ||"");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientAddress, setClientAddress] = useState<string | null>(null);
  const [business, setBusiness] = useState<BusinessDetails | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [emailError, setEmailError] = useState("");
  const [signError, setSignError] = useState("");
  const cameBack = searchParams.get("payment");
  useStillPage();
  const [tab, setTab] = useState<"current" |"past">("current");

  type ContractInfo = {
    text: string;
    signed_name: string | null;
    signed_at: string | null;
  } | null;
  const [contract, setContract] = useState<ContractInfo>(null);
  const [signName, setSignName] = useState("");
  const [confirmingSign, setConfirmingSign] = useState(false);
  const [signing, setSigning] = useState(false);

  type Business = {
    user_id: string;
    business_name: string;
    owner_name: string | null;
    zelle_handle?: string | null;
    cashapp_handle?: string | null;
    payment_methods?: string[] | null;
  };
  const [selectedBiz, setSelectedBiz] = useState<Business | null>(null);
    const [bizLookupLoading, setBizLookupLoading] = useState(true);
  const [bizError, setBizError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  const loadBusinesses = async (): Promise<Business[]> => {
    setBizLookupLoading(true);
    setBizError(null);
    const { data, error } = await supabase.rpc("list_businesses");
    setBizLookupLoading(false);
    if (error || !Array.isArray(data)) {
      setBizError("This page didn't load all the way. Check your internet, then try again.");
      return [];
    }
    const list = (data as Business[]).filter((b) =>
      (b.business_name ||"").toLowerCase().includes("reed digital group")
    );
    if (!list.length) setBizError("Invoices can't be opened here right now. Please try again later.");
    else setSelectedBiz(list[0]);
    return list;
  };

  useEffect(() => {
    (async () => {
      const list = await loadBusinesses();
      const savedEmail = localStorage.getItem("portal-email");
      if (savedEmail && list.length > 0) await loadClientData(savedEmail, list[0], false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadClientData = async (emailAddr: string, biz: Business, showError = true) => {
    const addr = emailAddr.toLowerCase().trim();
    const { data: clientRows, error: lookupError } = await supabase
      .rpc("get_portal_client", { p_email: addr, p_owner: biz.user_id });
    const clientData = Array.isArray(clientRows) ? clientRows[0] : null;

    if (!clientData) {
      if (showError) setEmailError(lookupError
        ? "We couldn't look that up. Please try again in a moment."
        : `We have no invoices for ${addr}. Use the email your invoice was sent to.`);
      if (!lookupError) localStorage.removeItem("portal-email");
      return false;
    }

    setClientName(clientData.company_name || clientData.owner_name ||"");
    setClientEmail(clientData.email);
    localStorage.setItem("portal-email", addr);
    if (clientData.contract_text && clientData.contract_hidden === false) {
      setContract({
        text: clientData.contract_text,
        signed_name: clientData.contract_signed_name || null,
        signed_at: clientData.contract_signed_at || null,
      });
    } else {
      setContract(null);
    }
    const { data: portal, error: portalError } = await supabase
      .rpc("get_portal_invoices", { p_email: addr, p_owner: biz.user_id });
    if (portalError) {
      setEmailError("Your invoices didn't open. Please try again in a moment.");
      return false;
    }
    const result = portal as unknown as { business: BusinessDetails; client: { address: string | null }; invoices: Invoice[] } | null;
    setClientId(clientData.id);
    setBusiness(result?.business ?? null);
    setClientAddress(result?.client.address ?? null);
    setInvoices(result?.invoices ?? []);
    setLoggedIn(true);
    return true;
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) return setEmailError(email.trim() ? "That email address doesn't look right. Please check it." : "Please type your email.");
    setEmailError("");
    if (!selectedBiz) return;
    setLoading(true);
    await loadClientData(email, selectedBiz);
    setLoading(false);
  };

  const handlePay = async (invoice: Invoice, payDeposit: boolean) => {
    const suffix = payDeposit ?"-dep" :"-once";
    setPayingId(invoice.id + suffix);
    try {
      const res = await supabase.functions.invoke("create-checkout", {
        body: {
          invoice_id: invoice.id,
          pay_deposit: payDeposit,
          payment_type:"one_time",
        },
      });
      if (res.error) throw res.error;
      if (!res.data?.url) throw new Error("No card page");
      window.location.href = res.data.url;
    } catch (err) {
      console.error("Card page didn't open:", err);
      toast.error("The card page didn't open. Nothing was charged. Please try again in a moment.");
      setPayingId(null);
    }
  };

  const handlePayMonthly = async (invoice: Invoice) => {
    setPayingId(invoice.id +"-monthly");
    try {
      const res = await supabase.functions.invoke("create-checkout", {
        body: {
          invoice_id: invoice.id,
          pay_monthly_plan: true,
        },
      });
      if (res.error) throw res.error;
      if (!res.data?.url) throw new Error("No card page");
      window.location.href = res.data.url;
    } catch (err) {
      console.error("Card page didn't open:", err);
      toast.error("The card page didn't open. Nothing was charged. Please try again in a moment.");
      setPayingId(null);
    }
  };

  const submitSignature = async () => {
    if (!clientEmail) return;
    const name = signName.trim();
    if (name.length < 2) return setSignError("Please type your full legal name.");
    setSignError("");
    setSigning(true);
    try {
      const res = await supabase.functions.invoke("sow-response", {
        body: { email: clientEmail, client_id: clientId, action:"sign_contract", signed_name: name },
      });
      if (res.error) throw res.error;
      toast.success("Signed. Thank you.");
      setContract((c) => c ? { ...c, signed_name: name, signed_at: new Date().toISOString() } : c);
      setConfirmingSign(false);
      setSignName("");
    } catch (err) {
      setSignError(friendlyError(err));
    }
    setSigning(false);
  };

  const signOut = () => {
    localStorage.removeItem("portal-email");
    setLoggedIn(false);
    setInvoices([]);
    setEmail("");
  };
  const current = invoices.filter((i) => i.status !== "paid"), past = invoices.filter((i) => i.status === "paid");
  const shown = tab === "current" ? current : past;
  const notice = cameBack === "success" ? "Your payment went through. Thank you."
    : cameBack === "cancelled" ? "You left the card page, so nothing was charged. You can pay whenever you are ready." : "";

  if (!loggedIn) return (
    <div className="flex min-h-screen flex-col bg-background">
      <AuthHeader label="Pay your invoice" />
      <main className="mx-auto w-full max-w-lg flex-1 px-5 pb-20 pt-10 md:pt-20">
        <AuthHeading title="Pay your invoice">Type the email your invoice was sent to.</AuthHeading>
        <form noValidate onSubmit={handleEmailSubmit} className="grid gap-5">
          <AuthNote good>{notice}</AuthNote>
          <Field label="Email" error={emailError}>{(p) => <input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />}</Field>
          <AuthNote>{bizError}</AuthNote>
          {bizError ? <Button type="button" variant="ink" className={authButton} onClick={loadBusinesses}>Try again</Button>
            : <Button type="submit" variant="ink" className={authButton} disabled={loading || bizLookupLoading}>{loading ? "Looking…" : "See my invoices"}</Button>}
          <Button variant="quiet" className="justify-self-center" asChild><Link to="/">Back to the home page</Link></Button>
        </form>
      </main>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          {business?.logo_url ? <img src={business.logo_url} alt={business.name} className="max-h-11 max-w-44 object-contain" /> : <p className="min-w-0 break-words font-display text-xl font-medium tracking-tight">{business?.name}</p>}
          <Button variant="soft" onClick={signOut}>Sign out</Button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
        <h1 className="break-words text-3xl font-medium tracking-tight md:text-4xl">Hello{clientName ? `, ${clientName}` : ""}</h1>
        <p className="mb-8 mt-2 break-words text-lg text-foreground/70">{clientEmail}</p>
        {notice && <div className="mb-6"><AuthNote good>{notice}</AuthNote></div>}

        {contract && (
          <Panel className="mb-8" title="Your contract" description={contract.signed_at ? undefined : "Please read it, then sign at the bottom."}>
            <div tabIndex={0} role="region" aria-label="Contract words" className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border p-4 text-base leading-relaxed">{contract.text}</div>
            {contract.signed_name && contract.signed_at ? (
              <div className="mt-5"><p className="break-words text-3xl" style={SIGNATURE}>{contract.signed_name}</p><p className="mt-1 text-lg font-medium text-success">Signed on {formatDate(contract.signed_at)}</p></div>
            ) : (
              <form noValidate className="mt-5 grid gap-4" onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (signName.trim().length < 2) return setSignError("Please type your full legal name.");
                setSignError("");
                if (confirmingSign) submitSignature(); else setConfirmingSign(true);
              }}>
                <Field label="Type your full legal name to sign" error={signError}>{(p) => <input {...p} value={signName} maxLength={120} autoComplete="name" onChange={(e) => { setSignName(e.target.value); setConfirmingSign(false); }} className={inputCls} />}</Field>
                {confirmingSign && <div><p className="break-words text-3xl" style={SIGNATURE}>{signName}</p><p className="mt-3 text-lg">You agree to be legally bound by this contract. Your typed name is your signature.</p></div>}
                <div className="flex flex-wrap gap-3"><Button type="submit" variant="ink" disabled={signing}>{signing ? "Signing…" : confirmingSign ? "Yes, I agree and sign" : "Sign the contract"}</Button>{confirmingSign && <Button type="button" variant="soft" disabled={signing} onClick={() => setConfirmingSign(false)}>Go back</Button>}</div>
              </form>
            )}
          </Panel>
        )}

        <div className="mb-6"><Segmented label="Which invoices" value={tab} onChange={setTab} options={[{ value: "current", label: `To pay (${current.length})` }, { value: "past", label: `Paid (${past.length})` }]} /></div>
        {shown.length === 0 ? (
          <Panel>{tab === "current"
            ? <EmptyState title="Nothing to pay" body="You are all caught up. New invoices show up here." action={past.length > 0 ? <Button variant="soft" onClick={() => setTab("past")}>See paid invoices</Button> : undefined} />
            : <EmptyState title="No paid invoices yet" body="Invoices you have paid show up here." action={<Button variant="soft" onClick={() => setTab("current")}>See what is due</Button>} />}</Panel>
        ) : (
          <div className="grid gap-8">{shown.map((inv) => <InvoiceCard key={inv.id} invoice={inv} client={{ name: clientName, email: clientEmail, address: clientAddress }} business={business} onPay={handlePay} onPayMonthly={handlePayMonthly} payingId={payingId} zelleHandle={selectedBiz?.zelle_handle} bizMethods={selectedBiz?.payment_methods} />)}</div>
        )}
        {business?.email && <p className="mt-10 text-base text-foreground/70">Need help? Write to <a href={`mailto:${business.email}`} className="break-words font-medium text-foreground underline underline-offset-4">{business.email}</a></p>}
      </main>
    </div>
  );
};

export default InvoicePortal;
