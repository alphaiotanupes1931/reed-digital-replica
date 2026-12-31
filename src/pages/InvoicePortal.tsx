import { useState, useEffect } from"react";
import { motion, AnimatePresence } from"framer-motion";
import { ArrowRight } from"lucide-react";
import { Button } from"@/components/ui/button";
import { Input } from"@/components/ui/input";
import { supabase } from"@/integrations/supabase/client";
import { toast } from"@/hooks/use-toast";
import { useSearchParams, Link } from"react-router-dom";
import logo from"@/assets/rdg-header-logo.png";
import { BusinessDetails, printInvoice, printReceipt } from"@/lib/printReceipt";
import { depositDue, formatMoney, invoiceBalance, itemsOf, lineTotal, paidSoFar } from"@/lib/home-office";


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

const PROCESSING_FEE_RATE = 0.029;
const PROCESSING_FEE_FLAT = 1.30;

const InvoiceDetailsCard = ({
  invoice,
  clientName,
  clientEmail,
  clientAddress,
  business,
}: {
  invoice: Invoice;
  clientName: string;
  clientEmail: string;
  clientAddress: string | null;
  business: BusinessDetails | null;
}) => {
  const isPaid = invoice.status ==="paid";
  const depositPending = depositDue(invoice) > 0;
  const basePrice = invoice.price;
  const isMonthly = invoice.payment_plan ==="monthly";
  const monthlyBase = invoice.plan_monthly_amount || invoice.price;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="border border-border mb-6 bg-background"
    >
      {/* Header */}
      <div className="border-b-2 border-foreground p-6 flex items-start justify-between">
        <div className="flex items-center gap-3">
          {business?.logo_url ? <img src={business.logo_url} alt={business.name} className="h-8 max-w-[10rem] object-contain" /> : <span className="text-lg font-bold text-foreground">{business?.name}</span>}
          <span className="text-xs text-foreground uppercase tracking-widest">Invoice{invoice.invoice_number ? ` ${invoice.invoice_number}` :""}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const ok = printInvoice({ invoice, clientName, clientEmail, clientAddress, business });
              if (!ok) toast({ title: "Pop-up blocked", description: "Allow pop-ups to save your invoice as a PDF.", variant: "destructive" });
            }}
            className="text-[10px] uppercase tracking-widest border border-border rounded-full px-3 py-1.5 hover:border-foreground transition-colors"
          >
            Invoice
          </button>
          {isPaid && <button
            onClick={() => {
              const ok = printReceipt({ invoice, clientName, clientEmail, clientAddress, business });
              if (!ok) toast({ title: "Pop-up blocked", description: "Allow pop-ups to print your receipt.", variant: "destructive" });
            }}
            className="text-[10px] uppercase tracking-widest border border-border rounded-full px-3 py-1.5 hover:border-foreground transition-colors"
          >
            Receipt
          </button>}
          {isPaid ? (
            <span className="text-xl font-black uppercase tracking-widest text-emerald-500 border-2 border-emerald-500 px-3 py-1">
              PAID
            </span>
          ) : (
            <span className="text-sm font-bold uppercase tracking-widest text-primary">
              {depositPending ? "DEPOSIT DUE" : "PENDING"}
            </span>
          )}
        </div>
      </div>


      {/* Bill To / From */}
      <div className="border-b-2 border-foreground p-6 grid md:grid-cols-2 gap-6">
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Bill To</p>
          <p className="text-lg font-bold text-foreground">{clientName}</p>
          <p className="text-sm text-foreground">{clientEmail}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">From</p>
          <p className="text-lg font-bold text-foreground">{business?.name}</p>
          {[business?.address, business?.email, business?.phone].filter(Boolean).map((v) => <p key={v} className="whitespace-pre-line text-sm text-foreground">{v}</p>)}
        </div>
      </div>

      {/* Line items */}
      <div className="p-6">
        {Array.isArray(invoice.line_items) && invoice.line_items.length > 0 && itemsOf(invoice).map((item, i) => (
          <div key={i} className="flex justify-between items-center gap-4 py-2 text-sm text-muted-foreground">
            <span>{item.description}{item.quantity !== 1 ? ` × ${item.quantity}` :""}</span>
            <span>{formatMoney(lineTotal(item))}</span>
          </div>
        ))}
        <div className="flex justify-between items-center py-2 border-b border-border">
          <span className="text-sm text-foreground">
            {invoice.service}
            {isMonthly && <span className="text-muted-foreground"> · Monthly</span>}
          </span>
          <span className="text-sm font-bold text-foreground">
            ${(isMonthly ? monthlyBase : basePrice).toLocaleString()}
            {isMonthly &&" / mo"}
          </span>
        </div>
        <div className="flex justify-between items-center pt-4">
          <span className="text-lg font-bold text-foreground">{isMonthly ?"Monthly total" :"Total"}</span>
          <span className="text-2xl font-bold text-foreground">
            ${(isMonthly ? monthlyBase : basePrice).toLocaleString()}
            {isMonthly && <span className="text-base font-normal text-muted-foreground"> / month</span>}
          </span>
        </div>
        {!isPaid && paidSoFar(invoice) > 0 && (
          <div className="flex justify-between items-center pt-3 text-sm text-foreground">
            <span>Already paid {formatMoney(paidSoFar(invoice))}</span>
            <span className="font-bold">{formatMoney(invoiceBalance(invoice))} left to pay</span>
          </div>
        )}
        {isMonthly && (
          <p className="text-xs text-muted-foreground mt-3">
            {invoice.plan_months
              ? `${invoice.plan_months} monthly payments`
              :"Ongoing monthly billing — no end date"}
          </p>
        )}
      </div>
    </motion.div>
  );
};

const PaymentOptions = ({
  invoice,
  onPay,
  onPayMonthly,
  payingId,
  zelleHandle,
  bizMethods,
}: {
  invoice: Invoice;
  onPay: (inv: Invoice, deposit: boolean) => void;
  onPayMonthly: (inv: Invoice) => void;
  payingId: string | null;
  zelleHandle?: string | null;
  bizMethods?: string[] | null;
}) => {
  const isPaid = invoice.status ==="paid";
  const depositPending = depositDue(invoice) > 0;

  // Prefer the business's current profile setting so toggling Zelle/Stripe in
  // the profile applies to every invoice. Fall back to per-invoice override.
  const methods =
    bizMethods && bizMethods.length > 0
      ? bizMethods.map((m) => m.trim().toLowerCase()).filter(Boolean)
      : (invoice.payment_method ||"stripe")
          .split(",")
          .map((m) => m.trim().toLowerCase())
          .filter(Boolean);
  const allowStripe = methods.includes("stripe");
  // Only the business's own Zelle details are ever shown.
  const zelleEmail = zelleHandle?.trim() ||"";
  const allowZelle = methods.includes("zelle") && !!zelleEmail;

  const baseAmount = depositPending && invoice.deposit_amount
    ? invoice.deposit_amount
    : invoiceBalance(invoice);

  const stripeFee = Math.round((baseAmount * PROCESSING_FEE_RATE + PROCESSING_FEE_FLAT) * 100) / 100;
  const stripeTotal = Math.round((baseAmount + stripeFee) * 100) / 100;
  const zelleTotal = baseAmount;

  const zelleUrl = `mailto:${zelleEmail}?subject=${encodeURIComponent("Zelle payment —" + invoice.service)}`;

  const zelleSuffix = depositPending ?"-dep" :"-once";
  const stripeSuffix = depositPending ?"-dep" :"-once";

  if (isPaid) return null;

  const isMonthlyPlan = invoice.payment_plan ==="monthly";
  const monthlyBase = invoice.plan_monthly_amount || invoice.price;
  const monthlyFee = Math.round((monthlyBase * PROCESSING_FEE_RATE + PROCESSING_FEE_FLAT) * 100) / 100;
  const monthlyStripe = Math.round((monthlyBase + monthlyFee) * 100) / 100;

  // ── Monthly plan: Stripe (recommended, auto-charged) vs Zelle (manual each month)
  if (isMonthlyPlan && !depositPending) {
    const bothMonthly = allowZelle && allowStripe;
    return (
      <>
        <div className="mb-3 border border-border bg-muted/30 p-4">
          <p className="text-xs text-foreground">
            This is a <span className="font-bold">monthly</span> plan
            {invoice.plan_months ? ` (${invoice.plan_months} payments)` :" with no end date (ongoing)"}.
            {" "}For monthly billing it is recommended to use Stripe so your payment is charged automatically each month.
          </p>
        </div>
        <div className={`mb-8 grid gap-4 ${bothMonthly ?"md:grid-cols-[1fr_auto_1fr] items-stretch" :"grid-cols-1"}`}>
          {allowZelle && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="border border-border bg-background p-6 flex flex-col"
            >
              <div className="flex-1">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Pay monthly with</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">Zelle</h3>
                <p className="text-3xl font-bold text-foreground mb-2">
                  ${monthlyBase.toLocaleString()}<span className="text-base font-normal text-muted-foreground"> / month</span>
                </p>
                <p className="text-xs text-emerald-500">No processing fee</p>
                <p className="text-xs text-muted-foreground mt-1">Send to: {zelleEmail}</p>
                <p className="text-xs text-primary mt-2">
                  You are responsible for sending this payment every month on your own — it is not automatic.
                </p>
              </div>
              <a
                href={zelleUrl}
                className="mt-6 w-full h-14 flex items-center justify-center text-sm uppercase tracking-widest border border-border text-foreground hover:bg-foreground hover:text-background transition-colors"
              >
                Pay with Zelle
              </a>
            </motion.div>
          )}

          {bothMonthly && (
            <div className="flex items-center justify-center">
              <span className="text-4xl md:text-5xl font-black text-primary tracking-tight">OR</span>
            </div>
          )}

          {allowStripe && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="border-2 border-foreground bg-background p-6 flex flex-col"
            >
              <div className="flex-1">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Recommended · Monthly</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">Card (Stripe)</h3>
                <p className="text-3xl font-bold text-foreground mb-2">
                  ${monthlyStripe.toLocaleString()}<span className="text-base font-normal text-muted-foreground"> / month</span>
                </p>
                <p className="text-xs text-emerald-500 font-bold">Includes ${monthlyFee.toLocaleString()} processing fee per month</p>
                <p className="text-xs text-muted-foreground mt-1">Charged automatically every month</p>
              </div>
              <button
                onClick={() => onPayMonthly(invoice)}
                disabled={payingId === invoice.id +"-monthly"}
                className="mt-6 w-full h-14 text-sm uppercase tracking-widest bg-foreground text-background hover:opacity-85 transition-opacity disabled:opacity-50"
              >
                {payingId === invoice.id +"-monthly" ?"Processing..." : `Start Monthly Plan — $${monthlyStripe.toLocaleString()}/mo`}
              </button>
              <p className="text-[10px] text-muted-foreground mt-3 text-center">
                {invoice.plan_months
                  ? `Cancels automatically after ${invoice.plan_months} payments.`
                  :"Continues each month until cancelled."}
              </p>
            </motion.div>
          )}
        </div>
      </>
    );
  }

  if (depositPending) {
    return (
      <>
        <div className="mb-8">
        <button
          onClick={() => onPay(invoice, true)}
          disabled={payingId === invoice.id +"-dep"}
          className="w-full h-14 text-sm uppercase tracking-widest border border-border text-foreground hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
        >
          {payingId === invoice.id +"-dep" ?"Processing..." : `Pay Deposit — $${invoice.deposit_amount?.toLocaleString()}`}
        </button>
        </div>
      </>
    );
  }

  const both = allowZelle && allowStripe;

  return (
    <>
      <div className={`mb-8 grid gap-4 ${both ?"md:grid-cols-[1fr_auto_1fr] items-stretch" :"grid-cols-1"}`}>
      {/* Zelle Card */}
      {allowZelle && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="border border-border bg-background p-6 flex flex-col"
        >
          <div className="flex-1">
            <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Pay with</p>
            <h3 className="text-2xl font-bold text-foreground mb-1">Zelle</h3>
            <p className="text-3xl font-bold text-foreground mb-2">${zelleTotal.toLocaleString()}</p>
            <p className="text-xs text-emerald-500">No processing fee</p>
            <p className="text-xs text-muted-foreground mt-1">Send to: {zelleEmail}</p>
          </div>
          <a
            href={zelleUrl}
            className="mt-6 w-full h-14 flex items-center justify-center text-sm uppercase tracking-widest border border-border text-foreground hover:bg-foreground hover:text-background transition-colors"
          >
            Pay with Zelle
          </a>
        </motion.div>
      )}

      {/* OR Divider */}
      {both && (
        <div className="flex items-center justify-center">
          <span className="text-4xl md:text-5xl font-black text-primary tracking-tight">OR</span>
        </div>
      )}

      {/* Stripe Card */}
      {allowStripe && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="border border-border bg-background p-6 flex flex-col"
        >
          <div className="flex-1">
            <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Pay with</p>
            <h3 className="text-2xl font-bold text-foreground mb-1">Card (Stripe)</h3>
            <p className="text-3xl font-bold text-foreground mb-2">${stripeTotal.toLocaleString()}</p>
            <p className="text-xs text-emerald-500 font-bold">Includes ${stripeFee.toLocaleString()} processing fee</p>
          </div>
          <button
            onClick={() => onPay(invoice, false)}
            disabled={payingId === invoice.id + stripeSuffix}
            className="mt-6 w-full h-14 text-sm uppercase tracking-widest border border-border text-foreground hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
          >
            {payingId === invoice.id + stripeSuffix
              ?"Processing..."
              :"Pay with Card (Stripe)"}
          </button>
        </motion.div>
      )}
      </div>
    </>
  );
};

const InvoiceDocument = ({
  invoice,
  clientName,
  clientEmail,
  clientAddress,
  business,
  onPay,
  onPayMonthly,
  payingId,
  zelleHandle,
  bizMethods,
}: {
  invoice: Invoice;
  clientName: string;
  clientEmail: string;
  clientAddress: string | null;
  business: BusinessDetails | null;
  onPay: (inv: Invoice, deposit: boolean) => void;
  onPayMonthly: (inv: Invoice) => void;
  payingId: string | null;
  zelleHandle?: string | null;
  bizMethods?: string[] | null;
}) => {
  return (
    <div className="mb-12">
      <InvoiceDetailsCard
        invoice={invoice}
        clientName={clientName}
        clientEmail={clientEmail}
        clientAddress={clientAddress}
        business={business}
      />
      <PaymentOptions
        invoice={invoice}
        onPay={onPay}
        onPayMonthly={onPayMonthly}
        payingId={payingId}
        zelleHandle={zelleHandle}
        bizMethods={bizMethods}
      />
    </div>
  );
};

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
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [bizLookupLoading, setBizLookupLoading] = useState(true);
  const [bizError, setBizError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  const loadBusinesses = async (): Promise<Business[]> => {
    setBizLookupLoading(true);
    setBizError(null);
    const { data, error } = await supabase.rpc("list_businesses");
    setBizLookupLoading(false);
    if (error || !Array.isArray(data)) {
      setBizError("Could not load businesses");
      return [];
    }
    const list = (data as Business[]).filter((b) =>
      (b.business_name ||"").toLowerCase().includes("reed digital group")
    );
    setBusinesses(list);
    if (list.length > 0) setSelectedBiz(list[0]);
    return list;
  };

  useEffect(() => {
    if (searchParams.get("payment") ==="success") {
      toast({ title:"Payment successful", description:"Thank you." });
    }
  }, [searchParams]);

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
    const { data: clientRows } = await supabase
      .rpc("get_portal_client", { p_email: addr, p_owner: biz.user_id });
    const clientData = Array.isArray(clientRows) ? clientRows[0] : null;

    if (!clientData) {
      if (showError) toast({ title:"No account found", description: `No invoices for ${addr}.`, variant:"destructive" });
      localStorage.removeItem("portal-email");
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
      toast({ title:"Your invoices couldn't be loaded", description:"Please try again in a moment.", variant:"destructive" });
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
    if (!selectedBiz) {
      setBizError("Select a business first");
      return;
    }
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
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err: any) {
      toast({ title:"Oopsie daisy...", description:"There is a technical issue. Contact support.", variant:"destructive" });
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
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err: any) {
      toast({ title:"Oopsie daisy...", description:"There is a technical issue. Contact support.", variant:"destructive" });
      setPayingId(null);
    }
  };

  const submitSignature = async () => {
    if (!clientEmail) return;
    const name = signName.trim();
    if (name.length < 2) {
      toast({ title:"Enter your full legal name", variant:"destructive" });
      return;
    }
    setSigning(true);
    try {
      const res = await supabase.functions.invoke("sow-response", {
        body: { email: clientEmail, client_id: clientId, action:"sign_contract", signed_name: name },
      });
      if (res.error) throw res.error;
      toast({ title:"Contract signed", description:"Thank you." });
      setContract((c) => c ? { ...c, signed_name: name, signed_at: new Date().toISOString() } : c);
      setConfirmingSign(false);
      setSignName("");
    } catch (err: any) {
      toast({ title:"Could not sign", description: err.message, variant:"destructive" });
    }
    setSigning(false);
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {!loggedIn && <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-0">
        <img src={logo} alt="" className="w-[500px] md:w-[700px] opacity-[0.03]" />
      </div>}

      {/* Top bar */}
      <div className="border-b border-border relative z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 hover:opacity-70 transition-opacity">
            {!loggedIn && <img src={logo} alt="RDG" className="h-5" />}
            <span className="text-xs text-foreground uppercase tracking-widest">Pay Invoice</span>
          </Link>
          {loggedIn && (
            <button
              onClick={() => {
                localStorage.removeItem("portal-email");
                setLoggedIn(false);
                setInvoices([]);
                setEmail("");
              }}
              className="text-xs text-foreground hover:text-primary transition-colors uppercase tracking-widest"
            >
              Sign out
            </button>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 relative z-10">
        <AnimatePresence mode="wait">
          {!loggedIn ? (
            <motion.div
              key="login"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="flex flex-col items-center justify-center min-h-[70vh]"
            >
              <motion.h1
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="text-5xl md:text-7xl font-bold text-foreground tracking-tight mb-2 text-center"
              >
                Pay Invoice
              </motion.h1>
              <p className="text-sm text-muted-foreground mb-12 text-center">Enter your info to see your bill.</p>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="w-full max-w-sm mb-6"
              >
                <p className="text-xs text-muted-foreground text-center mb-2">Business</p>
                <select
                  value={selectedBiz?.user_id ||""}
                  onChange={(e) => {
                    const biz = businesses.find((b) => b.user_id === e.target.value) || null;
                    setSelectedBiz(biz);
                    setBizError(null);
                  }}
                  disabled={bizLookupLoading}
                  className="w-full h-12 px-3 bg-transparent border border-border rounded-xl text-sm text-center text-foreground focus:outline-none focus:border-foreground"
                >
                  {bizLookupLoading && <option value="">Loading...</option>}
                  {!bizLookupLoading && businesses.length === 0 && <option value="">No businesses available</option>}
                  {businesses.map((b) => (
                    <option key={b.user_id} value={b.user_id}>
                      {b.business_name}
                    </option>
                  ))}
                </select>
                <div className="mt-2 min-h-[1.25rem] text-center text-xs">
                  {bizError && <span className="text-destructive">{bizError}</span>}
                </div>
              </motion.div>

              <motion.form
                onSubmit={handleEmailSubmit}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.7 }}
                className="w-full max-w-sm"
              >
                <div className="mb-4">
                  <Input
                    type="email"
                    placeholder="your@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-14 bg-transparent border-0 border-b border-border text-center text-base focus-visible:ring-0 focus-visible:border-foreground placeholder:text-foreground/30 text-foreground"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={loading || !selectedBiz}
                  variant="outline"
                  className="w-full h-12 text-xs uppercase tracking-widest rounded-full bg-foreground text-background hover:bg-foreground/85 border-transparent"
                >
                  {loading ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease:"linear" }}
                      className="h-4 w-4 border border-foreground/30 border-t-foreground rounded-full"
                    />
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </motion.form>
            </motion.div>
          ) : (
            <motion.div
              key="portal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
            >
              <div className="py-10 border-b border-border">
                <h1 className="text-3xl md:text-4xl font-bold text-foreground tracking-tight">
                  {clientName ? `Hi, ${clientName}` :"Hi"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">{clientEmail}</p>
              </div>

              {contract && (
                <div className="mt-8 border border-border bg-background">
                  <div className="border-b-2 border-foreground p-6 flex items-center justify-between">
                    <span className="text-xs text-foreground uppercase tracking-widest">Contract</span>
                    {contract.signed_name && contract.signed_at ? (
                      <span className="text-xl font-black uppercase tracking-widest text-emerald-500 border-2 border-emerald-500 px-3 py-1">SIGNED</span>
                    ) : (
                      <span className="text-sm font-bold uppercase tracking-widest text-primary">AWAITING SIGNATURE</span>
                    )}
                  </div>
                  <div className="p-6">
                    <pre className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">{contract.text}</pre>
                  </div>
                  {contract.signed_name && contract.signed_at ? (
                    <div className="border-t-2 border-foreground p-6 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Signed by</p>
                        <p className="text-3xl mt-1" style={{ fontFamily:"'Dancing Script','Brush Script MT',cursive" }}>{contract.signed_name}</p>
                        <p className="text-[10px] text-muted-foreground mt-1">on {new Date(contract.signed_at).toLocaleString()}</p>
                      </div>
                      <div
                        className="border border-emerald-500 text-emerald-500 px-4 py-2 font-black text-xl uppercase tracking-widest -rotate-6"
                        style={{ boxShadow:"inset 0 0 0 2px hsl(var(--background))" }}
                      >
                        ✓ Signed
                      </div>
                    </div>
                  ) : (
                    <div className="border-t-2 border-foreground p-6 space-y-3">
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Type your full legal name to sign</p>
                      <Input
                        value={signName}
                        onChange={(e) => setSignName(e.target.value)}
                        placeholder="Your full name"
                        className="h-14 bg-transparent border-0 border-b border-border rounded-xl text-2xl focus-visible:ring-0 focus-visible:border-foreground placeholder:text-foreground/30"
                        style={{ fontFamily:"'Dancing Script','Brush Script MT',cursive" }}
                      />
                      {signName.trim().length >= 2 && (
                        <p className="text-xs text-muted-foreground">Preview: <span className="text-2xl text-foreground" style={{ fontFamily:"'Dancing Script','Brush Script MT',cursive" }}>{signName}</span></p>
                      )}
                      <Button
                        onClick={() => setConfirmingSign(true)}
                        disabled={signName.trim().length < 2}
                        className="h-12 px-8 text-xs uppercase tracking-widest rounded-xl"
                      >
                        Submit Signature
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {confirmingSign && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6" onClick={() => !signing && setConfirmingSign(false)}>
                  <div className="bg-background border border-border max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
                    <p className="text-xs uppercase tracking-widest text-muted-foreground">Confirm signature</p>
                    <p className="mt-4 text-sm text-foreground leading-relaxed">
                      By clicking <span className="font-bold">Confirm & Sign</span>, you agree to be legally bound by the terms of this contract. Your typed name will serve as your electronic signature.
                    </p>
                    <p className="mt-4 text-3xl border-y border-border py-3 text-center" style={{ fontFamily:"'Dancing Script','Brush Script MT',cursive" }}>{signName}</p>
                    <div className="mt-6 flex gap-3">
                      <button onClick={() => setConfirmingSign(false)} disabled={signing} className="flex-1 h-11 border border-border text-xs uppercase tracking-widest hover:bg-muted">Cancel</button>
                      <Button onClick={submitSignature} disabled={signing} className="flex-1 h-11 text-xs uppercase tracking-widest rounded-xl">
                        {signing ?"Signing..." :"Confirm & Sign"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {(() => {
                const current = invoices.filter((i) => i.status !=="paid");
                const past = invoices.filter((i) => i.status ==="paid");
                const shown = tab ==="current" ? current : past;
                return (
                  <div className="pt-8">
                    <div className="flex gap-2 mb-6">
                      <button
                        onClick={() => setTab("current")}
                        className={`h-10 px-5 text-xs uppercase tracking-widest rounded-full border transition-colors ${
                          tab ==="current"
                            ?"bg-foreground text-background border-transparent"
                            :"border-border text-foreground hover:bg-muted"
                        }`}
                      >
                        Current ({current.length})
                      </button>
                      <button
                        onClick={() => setTab("past")}
                        className={`h-10 px-5 text-xs uppercase tracking-widest rounded-full border transition-colors ${
                          tab ==="past"
                            ?"bg-foreground text-background border-transparent"
                            :"border-border text-foreground hover:bg-muted"
                        }`}
                      >
                        Past Invoices ({past.length})
                      </button>
                    </div>

                    {shown.length === 0 ? (
                      <div className="py-20 text-center border-2 border-dashed border-border">
                        <p className="text-2xl font-bold text-foreground">
                          {tab ==="current" ?"No invoice yet" :"No past invoices"}
                        </p>
                        <p className="text-sm text-muted-foreground mt-2">
                          {tab ==="current" ?"Check back soon." :"Paid invoices will appear here."}
                        </p>
                      </div>
                    ) : (
                      shown.map((inv) => (
                        <InvoiceDocument
                          key={inv.id}
                          invoice={inv}
                          clientName={clientName}
                          clientEmail={clientEmail}
                          clientAddress={clientAddress}
                          business={business}
                          onPay={handlePay}
                          onPayMonthly={handlePayMonthly}
                          payingId={payingId}
                          zelleHandle={selectedBiz?.zelle_handle ?? null}
                          bizMethods={selectedBiz?.payment_methods ?? null}
                        />
                      ))
                    )}
                  </div>
                );
              })()}

              {business?.email && <div className="border-t border-border mt-12 py-8 text-center">
                <p className="text-xs text-muted-foreground">
                  Need help? Email <a href={`mailto:${business.email}`} className="text-primary hover:underline">{business.email}</a>
                </p>
              </div>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default InvoicePortal;
