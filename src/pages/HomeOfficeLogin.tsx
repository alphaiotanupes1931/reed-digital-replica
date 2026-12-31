import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout, { authButton, AuthHeading, AuthNote, PasswordField } from "@/components/home-office/AuthLayout";
import { Field, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/use-page-title";
import { supabase } from "@/integrations/supabase/client";
import { authError, isStrong } from "@/lib/auth-errors";
import { isEmail } from "@/lib/home-office";

type Mode = "login" | "signup";

const clearStoredAuth = () => {
  sessionStorage.removeItem("ho-token");
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage access errors
  }
};

const HomeOfficeLogin = () => {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [note, setNote] = useState<string>((useLocation().state as { note?: string } | null)?.note ?? "");
  const navigate = useNavigate();
  const signup = mode === "signup";
  usePageTitle(`${signup ? "Create Account" : "Sign in"} | Home Office`);

  // Send users to the right place only after they enter credentials.
  const routeAfterAuth = async (accessToken: string, userId: string) => {
    sessionStorage.setItem("ho-token", accessToken);
    // The owners' accounts skip setup and the payment step.
    const { data: u } = await supabase.auth.getUser();
    if (u.user?.email?.toLowerCase() === "terellebony@gmail.com" || u.user?.email?.toLowerCase() === "kimorataylor294@gmail.com") {
      navigate("/home-office");
      return;
    }
    const { data: profile } = await supabase.from("profiles").select("onboarded").eq("user_id", userId).maybeSingle();
    navigate(profile?.onboarded ? "/home-office" : "/home-office/onboarding");
  };

  useEffect(() => {
    clearStoredAuth();
    supabase.auth.signOut({ scope: "global" }).catch(() => undefined);
  }, []);

  const switchTo = (next: Mode) => { setMode(next); setErrors({}); setNote(""); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isEmail(email)) next.email = email.trim() ? "That email address doesn't look right. Please check it." : "Please type your email.";
    if (!password) next.password = "Please type your password.";
    else if (signup && !isStrong(password)) next.password = "Your password still needs the things listed below.";
    setErrors(next);
    setNote("");
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      const { data, error } = signup
        ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/home-office` } })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      if (data.session) await routeAfterAuth(data.session.access_token, data.session.user.id);
      else {
        switchTo("login");
        setNote(`Check your email. We sent a link to ${email.trim()}. Press it, then come back here and sign in.`);
      }
    } catch (err) {
      setErrors({ form: authError(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <AuthHeading title={signup ? "Create your account" : "Welcome back"}>
        {signup ? "It takes about a minute." : "Sign in to your Home Office."}
      </AuthHeading>

      <div role="group" aria-label="Sign in or create an account" className="mb-8 grid grid-cols-2 gap-2">
        {([["login", "I have an account"], ["signup", "I am new here"]] as const).map(([m, label]) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => switchTo(m)}
            className={`min-h-12 rounded-md border px-3 text-base ${mode === m ? "border-foreground bg-foreground text-background" : "border-foreground/30 hover:border-foreground"}`}>
            {label}
          </button>
        ))}
      </div>

      <form noValidate onSubmit={submit} className="grid gap-5">
        <AuthNote good>{note}</AuthNote>
        <Field label="Email" error={errors.email}>{(p) => <input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" />}</Field>
        <PasswordField label="Password" value={password} onChange={setPassword} error={errors.password} isNew={signup} rules={signup} />
        <AuthNote>{errors.form}</AuthNote>
        <Button type="submit" variant="ink" className={authButton} disabled={loading}>{loading ? "One moment…" : signup ? "Create my account" : "Sign in"}</Button>
        {!signup && <Button variant="quiet" className="justify-self-center" asChild><Link to="/home-office/forgot-password">I forgot my password</Link></Button>}
      </form>
    </AuthLayout>
  );
};

export default HomeOfficeLogin;
