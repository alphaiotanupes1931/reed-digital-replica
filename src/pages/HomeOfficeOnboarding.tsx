import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout, { authButton, AuthHeading, AuthNote, noQuestions, QuestionFields, questionErrors } from "@/components/home-office/AuthLayout";
import { Field, inputCls, Pick } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/home-office";
import { hashAnswer } from "@/lib/security-questions";

const REFERRAL_OPTIONS = ["Google search", "Social media", "Friend or colleague", "Existing RDG client", "Other"];
const PLAN = ["Invoices and estimates", "Personal and business bill trackers", "Notes, daily planner and tax records", "A private page for each client", "New tools when we add them", "Cancel anytime"];

type Step = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

const HomeOfficeOnboarding = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState<Step>(0);
  const [accountType, setAccountType] = useState<string>("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
  const [questions, setQuestions] = useState(noQuestions);
  const [methods, setMethods] = useState<string[]>([]);
  const [zelle, setZelle] = useState("");
  const [cashapp, setCashapp] = useState("");
  const [referral, setReferral] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const go = (next: Step) => { setErrors({}); setStep(next); window.scrollTo(0, 0); };
  /** Runs one save, and says under the form what went wrong if it fails. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setErrors({});
    try { await work(); } catch (e) { setErrors({ form: friendlyError(e) }); }
    setBusy(false);
  };
  /** Moves on when nothing is missing. */
  const check = (found: Record<string, string | false>, then: () => void) => (e: FormEvent) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(found).filter(([, v]) => v)) as Record<string, string>;
    setErrors(next);
    if (!Object.keys(next).length) then();
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        navigate("/home-office/login");
        return;
      }
      // The owners' accounts skip setup and the payment step.
      if (data.user.email?.toLowerCase() === "terellebony@gmail.com" || data.user.email?.toLowerCase() === "kimorataylor294@gmail.com") {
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
          setReady(true);
          // Returning from the card page
          if (params.get("checkout") === "success") {
            setStep(7);
            verifyAndEnter();
            return;
          }
          if (params.get("step") === "paywall" || p?.onboarded) setStep(7);
          else if (p?.account_type) setStep(1);
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const verifyAndEnter = () => run(async () => {
    const { data, error } = await supabase.functions.invoke("ho-check-subscription");
    if (error) throw error;
    if (!data?.subscribed) return setErrors({ form: "Your trial is still being set up. Wait a minute, then press the button again." });
    // mark onboarded if not already
    const { data: u } = await supabase.auth.getUser();
    if (u.user) await supabase.from("profiles").update({ onboarded: true }).eq("user_id", u.user.id);
    navigate("/home-office", { replace: true });
  });

  const pickType = (type: "owner" | "accountant") => run(async () => {
    if (!userId) return;
    const { error } = await supabase.from("profiles").upsert({ user_id: userId, account_type: type }, { onConflict: "user_id" });
    if (error) throw error;
    setAccountType(type);
    go(1);
  });

  // Accountants only give a name, then go to their own page.
  const saveAccountant = () => run(async () => {
    if (!userId) return;
    const { error } = await supabase.from("profiles").upsert({
      user_id: userId, full_name: fullName.trim(), account_type: "accountant", onboarded: true, recovery_setup_complete: true, subscribed: true,
    }, { onConflict: "user_id" });
    if (error) throw error;
    navigate("/home-office/accountant", { replace: true });
  });

  const saveProfile = () => run(async () => {
    if (!userId) return;
    const [h1, h2] = await Promise.all([hashAnswer(questions.a1), hashAnswer(questions.a2)]);
    const { error } = await supabase.from("profiles").upsert({
      user_id: userId,
      full_name: fullName.trim(),
      business_name: businessName.trim() || null,
      birthdate,
      phone: phone.trim(),
      security_question_1: questions.q1,
      security_answer_1_hash: h1,
      security_question_2: questions.q2,
      security_answer_2_hash: h2,
      recovery_setup_complete: true,
      zelle_handle: zelle.trim() || null,
      cashapp_handle: cashapp.trim() || null,
      payment_methods: methods,
      referral_source: referral,
      onboarded: false,
    }, { onConflict: "user_id" });
    if (error) throw error;
    go(7);
  });

  const subscribe = () => run(async () => {
    const { data, error } = await supabase.functions.invoke("ho-create-subscription");
    if (error || !data?.url) throw error ?? new Error("The card page didn't open. Please try again in a moment.");
    window.location.href = data.url;
  });

  const toggleMethod = (m: string) => setMethods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  const accountant = accountType === "accountant";

  if (!ready) return (
    <AuthLayout>
      <div role="status" aria-label="Opening your setup" className="grid gap-5"><Skeleton className="mx-auto h-9 w-2/3" /><Skeleton className="mt-4 h-12" /><Skeleton className="h-12" /><Skeleton className="h-14 rounded-full" /></div>
    </AuthLayout>
  );

  /** One question per screen: what it asks, the boxes, one big button and a way back. */
  const screen = (title: string, about: ReactNode, onSubmit: (e: FormEvent) => void, fields: ReactNode, back: Step) => (
    <>
      <AuthHeading eyebrow={accountant ? undefined : `Step ${step} of 7`} title={title}>{about}</AuthHeading>
      <form key={step} noValidate onSubmit={onSubmit} className="grid gap-5">
        {fields}
        <AuthNote>{errors.form}</AuthNote>
        <Button type="submit" variant="ink" className={authButton} disabled={busy}>{busy ? "Saving…" : "Continue"}</Button>
        <Button type="button" variant="quiet" className="justify-self-center" disabled={busy} onClick={() => go(back)}>Go back</Button>
      </form>
    </>
  );

  return (
    <AuthLayout>
      {step === 0 && (
        <>
          <AuthHeading eyebrow="Getting started" title="Which one are you?">We set things up a little differently for each.</AuthHeading>
          <div className="grid gap-3">
            {([["owner", "Business owner", "Send invoices, track your money and get ready for taxes."], ["accountant", "Accountant", "Look at your clients' records when they share them with you."]] as const).map(([type, title, about]) => (
              <button key={type} type="button" disabled={busy} onClick={() => pickType(type)} className="rounded-lg border border-foreground/30 px-5 py-5 text-left hover:border-foreground disabled:opacity-50">
                <span className="block text-xl font-medium">{title}</span>
                <span className="mt-1 block text-base text-foreground/70">{about}</span>
              </button>
            ))}
            <AuthNote>{errors.form}</AuthNote>
          </div>
        </>
      )}
      {step === 1 && screen("What is your name?", "We use it to greet you.",
        check({ name: !fullName.trim() && "Please type your name." }, () => (accountant ? saveAccountant() : go(2))),
        <Field label="Your full name" error={errors.name}>{(p) => <input {...p} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} autoFocus />}</Field>, 0)}
      {step === 2 && screen("In case you get locked out", "If you forget your password, we use these to make sure it is you.",
        check({ birthdate: !birthdate && "Please pick your birthday.", phone: !phone.trim() && "Please type your phone number." }, () => go(3)),
        <>
          <Field label="Your birthday" error={errors.birthdate} hint="Use your real birthday. You will need it if you forget your password.">{(p) => <input {...p} type="date" autoComplete="bday" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className={inputCls} />}</Field>
          <Field label="Your phone number" error={errors.phone} hint="Only used to help you get back in.">{(p) => <input {...p} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />}</Field>
        </>, 1)}
      {step === 3 && screen("Pick 2 questions", "We ask you these if you forget your password. Your answers are scrambled before they are saved, so nobody can read them.",
        check(questionErrors(questions), () => go(4)),
        <QuestionFields value={questions} onChange={setQuestions} errors={errors} />, 2)}
      {step === 4 && screen("What is your business called?", "Your clients see this name on your invoices.",
        check({ business: !businessName.trim() && "Please type your business name." }, () => go(5)),
        <Field label="Business name" error={errors.business}>{(p) => <input {...p} autoComplete="organization" value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputCls} autoFocus />}</Field>, 3)}
      {step === 5 && screen("How do your clients pay you?", "Pick any you use. If you use none of these, just press Continue. You can change this later in Settings.",
        check({}, () => go(6)),
        <>
          <div role="group" aria-label="Ways clients pay you" className="grid grid-cols-2 gap-2">
            <Pick on={methods.includes("zelle")} onClick={() => toggleMethod("zelle")}>Zelle</Pick>
            <Pick on={methods.includes("cashapp")} onClick={() => toggleMethod("cashapp")}>Cash App</Pick>
          </div>
          {methods.includes("zelle") && <Field label="Your Zelle email or phone" optional>{(p) => <input {...p} value={zelle} onChange={(e) => setZelle(e.target.value)} className={inputCls} />}</Field>}
          {methods.includes("cashapp") && <Field label="Your Cash App name" hint="It starts with a $ sign." optional>{(p) => <input {...p} value={cashapp} onChange={(e) => setCashapp(e.target.value)} className={inputCls} />}</Field>}
        </>, 4)}
      {step === 6 && screen("How did you find us?", "Pick the closest one.",
        check({ form: !referral && "Please pick one." }, saveProfile),
        <div role="group" aria-label="How you found us" className="grid gap-2">{REFERRAL_OPTIONS.map((o) => <Pick key={o} on={referral === o} onClick={() => setReferral(o)}>{o}</Pick>)}</div>, 5)}
      {step === 7 && (
        <>
          <AuthHeading eyebrow="Step 7 of 7" title="One last step">Try it free for 7 days. If you cancel before then, you pay nothing.</AuthHeading>
          <div className="rounded-lg border border-border p-6 md:p-8">
            <p className="font-display text-4xl font-medium tracking-tight">$20 <span className="text-lg font-normal text-foreground/70">a month</span></p>
            <p className="mt-2 text-lg font-medium">First 7 days free</p>
            <ul className="mt-5 divide-y divide-border border-t border-border text-lg">{PLAN.map((t) => <li key={t} className="py-3">{t}</li>)}</ul>
          </div>
          <div className="mt-6 grid gap-4">
            {params.get("checkout") === "cancel" && !errors.form && <AuthNote good>You left the card page, so nothing was charged. You can try again below.</AuthNote>}
            <AuthNote>{errors.form}</AuthNote>
            {params.get("checkout") === "success"
              ? <Button variant="ink" className={authButton} disabled={busy} onClick={verifyAndEnter}>{busy ? "Checking…" : "Open my Home Office"}</Button>
              : <Button variant="ink" className={authButton} disabled={busy} onClick={subscribe}>{busy ? "Opening…" : "Start my free trial"}</Button>}
            <div className="flex justify-between">
              <Button variant="quiet" disabled={busy} onClick={() => go(6)}>Go back</Button>
              <Button variant="quiet" onClick={async () => { await supabase.auth.signOut({ scope: "local" }).catch(() => undefined); navigate("/home-office/welcome"); }}>Sign out</Button>
            </div>
          </div>
        </>
      )}
    </AuthLayout>
  );
};

export default HomeOfficeOnboarding;
