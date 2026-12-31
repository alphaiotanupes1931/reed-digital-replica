import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout, { authButton, AuthHeading, AuthNote, PasswordField } from "@/components/home-office/AuthLayout";
import { Field, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { callFunction } from "@/hooks/use-home-office";
import { supabase } from "@/integrations/supabase/client";
import { authError, isStrong } from "@/lib/auth-errors";
import { isEmail } from "@/lib/home-office";

const HomeOfficeForgotPassword = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState<"" | "lookup" | "email" | "reset">("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [email, setEmail] = useState("");
  const [questions, setQuestions] = useState<[string, string]>(["", ""]);
  const [form, setForm] = useState({ birthdate: "", a1: "", a2: "", password: "", again: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const run = async (what: typeof busy, work: () => Promise<void>) => {
    setBusy(what);
    setErrors({});
    setNote("");
    try { await work(); } catch (e) {
      const tries = what === "reset" ? failedAttempts + 1 : 0;
      setFailedAttempts(tries);
      setErrors({ form: authError(e) + (tries >= 5 ? " If it still doesn't work, write to treed@reeddigitalgroup.com and we will help." : "") });
    }
    setBusy("");
  };
  const emailOk = () => {
    if (isEmail(email)) return true;
    setNote("");
    setErrors({ email: email.trim() ? "That email address doesn't look right. Please check it." : "Please type your email first." });
    return false;
  };

  const sendLink = () => emailOk() && run("email", async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/home-office/reset-password` });
    if (error) throw error;
    setNote(`Check your email. If ${email.trim()} has an account, a link to pick a new password is on its way.`);
  });

  const lookup = (e: FormEvent) => {
    e.preventDefault();
    if (emailOk()) run("lookup", async () => {
      const found = await callFunction<{ question_1: string; question_2: string }>("ho-recovery", { action: "get_questions", email: email.trim() });
      setQuestions([found.question_1, found.question_2]);
      setStep(2);
    });
  };

  const reset = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.birthdate) next.birthdate = "Please pick your birthday.";
    if (!form.a1.trim()) next.a1 = "Please type your answer.";
    if (!form.a2.trim()) next.a2 = "Please type your answer.";
    if (!isStrong(form.password)) next.password = "Your password still needs the things listed below.";
    else if (form.password !== form.again) next.again = "The two passwords don't match.";
    if (Object.keys(next).length) return setErrors(next);
    run("reset", async () => {
      await callFunction("ho-recovery", { action: "reset_password", email: email.trim(), birthdate: form.birthdate, answer_1: form.a1, answer_2: form.a2, new_password: form.password });
      navigate("/home-office/login", { state: { note: "Your new password is saved. Sign in with it below." } });
    });
  };

  return (
    <AuthLayout>
      <AuthHeading eyebrow={`Step ${step} of 2`} title={step === 1 ? "Forgot your password?" : "Answer your questions"}>
        {step === 1 ? "Type the email you sign in with." : "If everything matches, your new password works right away."}
      </AuthHeading>
      {step === 1 ? (
        <form noValidate onSubmit={lookup} className="grid gap-5">
          <Field label="Email" error={errors.email}>{(p) => <input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />}</Field>
          <AuthNote good>{note}</AuthNote>
          <AuthNote>{errors.form}</AuthNote>
          <Button type="submit" variant="ink" className={authButton} disabled={!!busy}>{busy === "lookup" ? "Looking…" : "Answer my questions"}</Button>
          <Button type="button" variant="soft" className={authButton} disabled={!!busy} onClick={sendLink}>{busy === "email" ? "Sending…" : "Email me a link instead"}</Button>
          <Button variant="quiet" className="justify-self-center" asChild><Link to="/home-office/login">Back to sign in</Link></Button>
        </form>
      ) : (
        <form noValidate onSubmit={reset} className="grid gap-5">
          <Field label="Your birthday" error={errors.birthdate}>{(p) => <input {...p} type="date" autoComplete="bday" value={form.birthdate} onChange={(e) => set({ birthdate: e.target.value })} className={inputCls} />}</Field>
          <Field label={questions[0]} error={errors.a1}>{(p) => <input {...p} autoComplete="off" value={form.a1} onChange={(e) => set({ a1: e.target.value })} className={inputCls} />}</Field>
          <Field label={questions[1]} error={errors.a2}>{(p) => <input {...p} autoComplete="off" value={form.a2} onChange={(e) => set({ a2: e.target.value })} className={inputCls} />}</Field>
          <PasswordField label="New password" isNew rules value={form.password} onChange={(password) => set({ password })} error={errors.password} />
          <PasswordField label="New password again" isNew value={form.again} onChange={(again) => set({ again })} error={errors.again} />
          <AuthNote>{errors.form}</AuthNote>
          <Button type="submit" variant="ink" className={authButton} disabled={!!busy}>{busy ? "Checking…" : "Save my new password"}</Button>
          <Button type="button" variant="quiet" className="justify-self-center" onClick={() => { setStep(1); setErrors({}); }}>Go back</Button>
        </form>
      )}
    </AuthLayout>
  );
};

export default HomeOfficeForgotPassword;
