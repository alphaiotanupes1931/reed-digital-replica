import { useEffect, useState } from"react";
import { useNavigate, useSearchParams } from"react-router-dom";
import { motion } from"framer-motion";
import { supabase } from"@/integrations/supabase/client";
import { useToast } from"@/hooks/use-toast";
import AuthLayout, { AuthEyebrow, AuthHeading, authButton, authInput, authLabel, authLink, authOption, authOptionOff, authOptionOn } from "@/components/home-office/AuthLayout";
import { SECURITY_QUESTIONS, hashAnswer } from"@/lib/security-questions";

const REFERRAL_OPTIONS = [
"Google search",
"Social media",
"Friend or colleague",
"Existing RDG client",
"Other",
];

const PAYMENT_OPTIONS: { value:"zelle" |"cashapp"; label: string; placeholder: string }[] = [
  { value:"zelle", label:"Zelle", placeholder:"Email or phone for Zelle" },
  { value:"cashapp", label:"Cash App", placeholder:"$yourtag" },
];

const HomeOfficeOnboarding = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6 | 7>(0);
  const [accountType, setAccountType] = useState<"owner" |"accountant" |"">("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
  const [q1, setQ1] = useState("");
  const [a1, setA1] = useState("");
  const [q2, setQ2] = useState("");
  const [a2, setA2] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [zelle, setZelle] = useState("");
  const [cashapp, setCashapp] = useState("");
  const [referral, setReferral] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        navigate("/home-office/login");
        return;
      }
      // Owner bypass — skip onboarding/paywall entirely
      if (data.user.email?.toLowerCase() ==="terellebony@gmail.com" || data.user.email?.toLowerCase() ==="kimorataylor294@gmail.com") {
        navigate("/home-office", { replace: true });
        return;
      }
      setUserId(data.user.id);
      supabase
        .from("profiles")
        .select("full_name, business_name, onboarded, subscribed, account_type")
        .eq("user_id", data.user.id)
        .maybeSingle()
        .then(({ data: p }) => {
          if (p?.full_name) setFullName(p.full_name);
          if (p?.business_name) setBusinessName(p.business_name);
          if (p?.account_type) setAccountType(p.account_type);
          // Returning from Stripe checkout
          if (params.get("checkout") ==="success") {
            setStep(7);
            verifyAndEnter();
            return;
          }
          if (params.get("step") ==="paywall" || p?.onboarded) {
            setStep(7);
          } else if (p?.account_type) {
            setStep(1);
          }
        });
    });
  }, [navigate]);

  const verifyAndEnter = async () => {
    setVerifying(true);
    try {
      const { data, error } = await supabase.functions.invoke("ho-check-subscription");
      if (error) throw error;
      if (data?.subscribed) {
        // mark onboarded if not already
        const { data: u } = await supabase.auth.getUser();
        if (u.user) {
          await supabase
            .from("profiles")
            .update({ onboarded: true })
            .eq("user_id", u.user.id);
        }
        navigate("/home-office", { replace: true });
      } else {
        toast({
          title:"Subscription not active yet",
          description:"If you just paid, give it a moment and retry.",
        });
      }
    } catch (err: any) {
      toast({ title:"Couldn't verify", description: err.message, variant:"destructive" });
    } finally {
      setVerifying(false);
    }
  };

  const handleAccountTypeNext = async (type:"owner" |"accountant") => {
    setAccountType(type);
    if (!userId) return;
    await supabase.from("profiles").upsert({ user_id: userId, account_type: type } as any, { onConflict:"user_id" });
    if (type ==="accountant") {
      // Accountants: skip biz/payments/paywall steps and land on their dashboard.
      // We still capture a name so they look like a person to clients.
      setStep(1);
    } else {
      setStep(1);
    }
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    if (accountType ==="accountant") {
      // Accountant signup: save name + mark onboarded, send to accountant dashboard.
      (async () => {
        if (!userId) return;
        setLoading(true);
        try {
          const { error } = await supabase.from("profiles").upsert({
            user_id: userId,
            full_name: fullName.trim(),
            account_type:"accountant",
            onboarded: true,
            recovery_setup_complete: true,
            subscribed: true,
          } as any, { onConflict:"user_id" });
          if (error) throw error;
          navigate("/home-office/accountant", { replace: true });
        } catch (err: any) {
          toast({ title:"Couldn't save", description: err.message, variant:"destructive" });
        } finally { setLoading(false); }
      })();
      return;
    }
    setStep(2);
  };

  const handleBirthPhoneNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!birthdate || !phone.trim()) return;
    setStep(3);
  };

  const handleSecurityNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q1 || !q2 || !a1.trim() || !a2.trim()) return;
    if (q1 === q2) {
      toast({ title:"Pick two different questions", variant:"destructive" });
      return;
    }
    setStep(4);
  };

  const handleBusinessNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    setStep(5);
  };

  const handlePaymentsNext = (e: React.FormEvent) => {
    e.preventDefault();
    setStep(6);
  };

  const toggleMethod = (m: string) =>
    setMethods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!referral || !userId) return;
    setLoading(true);
    try {
      const [h1, h2] = await Promise.all([hashAnswer(a1), hashAnswer(a2)]);
      const { error } = await supabase
        .from("profiles")
        .upsert(
          {
            user_id: userId,
            full_name: fullName.trim(),
            business_name: businessName.trim() || null,
            birthdate,
            phone: phone.trim(),
            security_question_1: q1,
            security_answer_1_hash: h1,
            security_question_2: q2,
            security_answer_2_hash: h2,
            recovery_setup_complete: true,
            zelle_handle: zelle.trim() || null,
            cashapp_handle: cashapp.trim() || null,
            payment_methods: methods,
            referral_source: referral,
            onboarded: false,
          },
          { onConflict:"user_id" }
        );
      if (error) throw error;
      setStep(7);
    } catch (err: any) {
      toast({ title:"Couldn't save", description: err.message, variant:"destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = async () => {
    setCheckoutLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("ho-create-subscription");
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (err: any) {
      toast({ title:"Couldn't start checkout", description: err.message, variant:"destructive" });
      setCheckoutLoading(false);
    }
  };

  return (
    <AuthLayout>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <AuthEyebrow>{step === 0 ?"Account type" : `Step ${step} of 7`}</AuthEyebrow>
        </motion.div>

        {step === 0 ? (
          <motion.div
            key="step0"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <AuthHeading title="Are you a business owner or an accountant?">
              We set up your workspace differently for each.
            </AuthHeading>
            <div className="grid grid-cols-1 gap-2">
              <button onClick={() => handleAccountTypeNext("owner")} className="rounded-lg border border-border px-5 py-4 text-left transition-colors hover:border-foreground">
                <div className="text-sm font-medium">Business owner</div>
                <div className="text-xs text-muted-foreground mt-1">Track income, expenses, invoices, taxes, and notify your accountant.</div>
              </button>
              <button onClick={() => handleAccountTypeNext("accountant")} className="rounded-lg border border-border px-5 py-4 text-left transition-colors hover:border-foreground">
                <div className="text-sm font-medium">Accountant</div>
                <div className="text-xs text-muted-foreground mt-1">Get an Accountant ID, accept client requests, and review their books.</div>
              </button>
            </div>
          </motion.div>
        ) : step === 1 ? (
          <motion.form
            key="step1"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleNext}
            className="space-y-5"
          >
            <AuthHeading title="What's your name?">
              We'll use this across your Home Office.
            </AuthHeading>
            <div>
              <label className={authLabel}>
                Full Name
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={authInput}
                required
                autoFocus
              />
            </div>
            <button type="submit" className={authButton}>
              Continue
            </button>
          </motion.form>
        ) : step === 2 ? (
          <motion.form
            key="step2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleBirthPhoneNext}
            className="space-y-5"
          >
            <AuthHeading title="A few recovery details.">
              Please enter your <span className="font-medium text-foreground">correct birthdate</span> — this will be used in password recovery if you ever get locked out.
            </AuthHeading>
            <div>
              <label className={authLabel}>Birthdate</label>
              <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className={authInput} required />
            </div>
            <div>
              <label className={authLabel}>Phone number</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={authInput} placeholder="(555) 555-5555" required />
              <p className="text-xs text-muted-foreground mt-2">Used for recovery only.</p>
            </div>
            <button type="submit" className={authButton}>Continue</button>
          </motion.form>
        ) : step === 3 ? (
          <motion.form
            key="step3sec"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSecurityNext}
            className="space-y-5"
          >
            <AuthHeading title="Pick 2 security questions.">
              If you forget your password we'll ask these along with your email and birthdate. Answers are hashed before storage.
            </AuthHeading>
            <div>
              <label className={authLabel}>Question 1</label>
              <select value={q1} onChange={(e) => setQ1(e.target.value)} className={authInput} required>
                <option value="">Select a question…</option>
                {SECURITY_QUESTIONS.filter((q) => q !== q2).map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
              <input value={a1} onChange={(e) => setA1(e.target.value)} className={`${authInput} mt-2`} placeholder="Your answer" required />
            </div>
            <div>
              <label className={authLabel}>Question 2</label>
              <select value={q2} onChange={(e) => setQ2(e.target.value)} className={authInput} required>
                <option value="">Select a question…</option>
                {SECURITY_QUESTIONS.filter((q) => q !== q1).map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
              <input value={a2} onChange={(e) => setA2(e.target.value)} className={`${authInput} mt-2`} placeholder="Your answer" required />
            </div>
            <button type="submit" className={authButton}>Continue</button>
          </motion.form>
        ) : step === 4 ? (
          <motion.form
            key="step2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleBusinessNext}
            className="space-y-5"
          >
            <AuthHeading title="What's your business called?">
              This is the name your clients will see in the Client Portal when they go to pay you.
            </AuthHeading>
            <div>
              <label className={authLabel}>
                Business Name
              </label>
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className={authInput}
                required
                autoFocus
              />
            </div>
            <button type="submit" className={authButton}>
              Continue
            </button>
          </motion.form>
        ) : step === 5 ? (
          <motion.form
            key="step3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handlePaymentsNext}
            className="space-y-5"
          >
            <AuthHeading title="How do your clients pay you?">
              Pick all that apply. We'll show these in your Client Portal so clients know how to send payment. You can add Stripe later from Profile.
            </AuthHeading>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((opt) => {
                const on = methods.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleMethod(opt.value)}
                    className={`${authOption} ${on ? authOptionOn : authOptionOff}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {methods.includes("zelle") && (
              <div>
                <label className={authLabel}>Zelle</label>
                <input value={zelle} onChange={(e) => setZelle(e.target.value)} className={authInput} placeholder="email or phone" />
              </div>
            )}
            {methods.includes("cashapp") && (
              <div>
                <label className={authLabel}>Cash App</label>
                <input value={cashapp} onChange={(e) => setCashapp(e.target.value)} className={authInput} placeholder="$yourtag" />
              </div>
            )}
            <button type="submit" className={authButton}>Continue</button>
          </motion.form>
        ) : step === 6 ? (
          <motion.form
            key="step4"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSaveProfile}
            className="space-y-5"
          >
            <AuthHeading title="How did you find us?">
              Helps us know what's working.
            </AuthHeading>
            <div className="space-y-2">
              {REFERRAL_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setReferral(opt)}
                  className={`${authOption} w-full text-left ${referral === opt ? authOptionOn : authOptionOff}`}
                >
                  {opt}
                </button>
              ))}
            </div>
            <button type="submit" disabled={loading || !referral} className={authButton}>
              {loading ?"Saving..." :"Continue"}
            </button>
          </motion.form>
        ) : (
          <motion.div
            key="step5"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="space-y-5"
          >
            <AuthHeading title="One last step.">
              Start your 7-day free trial. Cancel anytime before it ends and you won't be charged.
            </AuthHeading>

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1, duration: 0.5 }}
              className="rounded-lg border border-border p-6 md:p-8"
            >
              <div className="flex items-baseline gap-2">
                <span className="font-display text-4xl font-medium tracking-tight">$20</span>
                <span className="text-xs text-muted-foreground">/ month</span>
              </div>
              <p className="mt-2 text-xs text-brand-ink uppercase tracking-widest">7 days free</p>
              <ul className="mt-5 space-y-2 text-sm text-muted-foreground">
                {[
"Full Home Office suite",
"Work Assistant, Bills, Invoices",
"Client Portal for your clients",
"All future tools included",
"Cancel anytime",
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-brand">—</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {params.get("checkout") ==="success" ? (
              <button
                onClick={verifyAndEnter}
                disabled={verifying}
                className={authButton}
              >
                {verifying ?"Verifying..." :"Enter Home Office"}
              </button>
            ) : (
              <button
                onClick={handleSubscribe}
                disabled={checkoutLoading}
                className={authButton}
              >
                {checkoutLoading ?"Loading checkout..." :"Start Free Trial"}
              </button>
            )}

            {params.get("checkout") ==="cancel" && (
              <p className="text-sm text-muted-foreground text-center">
                Checkout canceled. You can try again above.
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(6)}
                className={authLink}
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => navigate("/home-office/welcome")}
                className={authLink}
              >
                Exit
              </button>
            </div>
          </motion.div>
        )}
    </AuthLayout>
  );
};

export default HomeOfficeOnboarding;