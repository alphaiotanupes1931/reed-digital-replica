import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout, { authButton, AuthHeading, AuthNote, PasswordField } from "@/components/home-office/AuthLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { authError, isStrong } from "@/lib/auth-errors";

const HomeOfficeResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<"checking" | "ready" | "ended">("checking");
  const [errors, setErrors] = useState<{ password?: string; again?: string; form?: string }>({});

  useEffect(() => {
    // The link in the email signs the person in for a moment; without that, the link is used up or too old.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => { if (session) setLink("ready"); });
    supabase.auth.getSession()
      .then(({ data }) => setLink((now) => (data.session || now === "ready" ? "ready" : "ended")))
      .catch(() => setLink((now) => (now === "ready" ? now : "ended")));
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isStrong(password)) return setErrors({ password: "Your password still needs the things listed below." });
    if (password !== again) return setErrors({ again: "The two passwords don't match." });
    setErrors({});
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password }).catch((error) => ({ error }));
    setLoading(false);
    if (error) return setErrors({ form: authError(error) });
    navigate("/home-office");
  };

  if (link === "ended") return (
    <AuthLayout>
      <AuthHeading title="This link has run out">Each link works once and only for a short time. We can send you a new one.</AuthHeading>
      <Button variant="ink" className={authButton} asChild><Link to="/home-office/forgot-password">Get a new link</Link></Button>
    </AuthLayout>
  );
  return (
    <AuthLayout>
      <AuthHeading title="Pick a new password">You will use it the next time you sign in.</AuthHeading>
      {link === "checking" ? (
        <div role="status" aria-label="Checking your link" className="grid gap-5"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-14 rounded-full" /></div>
      ) : (
        <form noValidate onSubmit={submit} className="grid gap-5">
          <PasswordField label="New password" isNew rules value={password} onChange={setPassword} error={errors.password} />
          <PasswordField label="New password again" isNew value={again} onChange={setAgain} error={errors.again} />
          <AuthNote>{errors.form}</AuthNote>
          <Button type="submit" variant="ink" className={authButton} disabled={loading}>{loading ? "Saving…" : "Save my new password"}</Button>
        </form>
      )}
    </AuthLayout>
  );
};

export default HomeOfficeResetPassword;
