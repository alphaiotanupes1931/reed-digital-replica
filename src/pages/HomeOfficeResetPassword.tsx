import { useEffect, useState } from"react";
import { useNavigate } from"react-router-dom";
import { motion } from"framer-motion";
import { supabase } from"@/integrations/supabase/client";
import { useToast } from"@/hooks/use-toast";
import AuthLayout, { AuthHeading, authButton, authInput, authLabel } from "@/components/home-office/AuthLayout";

const RULES = [
  { test: (p: string) => p.length >= 8, label:"At least 8 characters" },
  { test: (p: string) => /[A-Z]/.test(p), label:"1 uppercase letter" },
  { test: (p: string) => /[0-9]/.test(p), label:"1 number" },
  { test: (p: string) => /[^A-Za-z0-9]/.test(p), label:"1 special character" },
];

const HomeOfficeResetPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // The recovery link sets a temporary session; wait for auth to be ready
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!RULES.every((r) => r.test(password))) {
      toast({
        title:"Weak password",
        description:"8+ chars, 1 uppercase, 1 number, 1 special character.",
        variant:"destructive",
      });
      return;
    }
    if (password !== confirm) {
      toast({ title:"Passwords don't match", variant:"destructive" });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast({ title:"Password updated" });
      navigate("/home-office");
    } catch (err: any) {
      toast({ title:"Update failed", description: err.message, variant:"destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <AuthHeading title="Reset Password">by RDG</AuthHeading>
          </motion.div>

          {!ready ? (
            <p className="text-center text-xs uppercase tracking-widest text-muted-foreground">
              Validating reset link...
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className={authLabel}>New Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={authInput}
                  required
                  autoComplete="new-password"
                />
                <ul className="mt-3 space-y-1 text-xs">
                  {RULES.map((r) => {
                    const ok = r.test(password);
                    return (
                      <li key={r.label} className={ok ?"text-brand-ink" :"text-muted-foreground"}>
                        [{ok ?"x" :""}] {r.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <label className={authLabel}>Confirm</label>
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className={authInput}
                  required
                  autoComplete="new-password"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className={authButton}
              >
                {loading ?"Updating..." :"Update Password"}
              </button>
            </form>
          )}
    </AuthLayout>
  );
};

export default HomeOfficeResetPassword;