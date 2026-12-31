import { useEffect, useState } from"react";
import { useNavigate } from"react-router-dom";
import { motion } from"framer-motion";
import { supabase } from"@/integrations/supabase/client";
import { useToast } from"@/hooks/use-toast";
import AuthLayout, { AuthEyebrow, AuthHeading, authButton, authInput, authLabel } from "@/components/home-office/AuthLayout";
import { SECURITY_QUESTIONS, hashAnswer } from"@/lib/security-questions";

const HomeOfficeRecoverySetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
  const [q1, setQ1] = useState("");
  const [a1, setA1] = useState("");
  const [q2, setQ2] = useState("");
  const [a2, setA2] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        navigate("/home-office/login");
        return;
      }
      setUserId(data.user.id);
      supabase
        .from("profiles")
        .select("birthdate, phone, security_question_1, security_question_2, recovery_setup_complete")
        .eq("user_id", data.user.id)
        .maybeSingle()
        .then(({ data: p }) => {
          if (p?.birthdate) setBirthdate(p.birthdate);
          if (p?.phone) setPhone(p.phone);
          if (p?.security_question_1) setQ1(p.security_question_1);
          if (p?.security_question_2) setQ2(p.security_question_2);
        });
    });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    if (!birthdate || !phone || !q1 || !q2 || !a1.trim() || !a2.trim()) return;
    if (q1 === q2) {
      toast({ title:"Pick two different questions", variant:"destructive" });
      return;
    }
    setLoading(true);
    try {
      const [h1, h2] = await Promise.all([hashAnswer(a1), hashAnswer(a2)]);
      const { error } = await supabase
        .from("profiles")
        .update({
          birthdate,
          phone: phone.trim(),
          security_question_1: q1,
          security_answer_1_hash: h1,
          security_question_2: q2,
          security_answer_2_hash: h2,
          recovery_setup_complete: true,
        })
        .eq("user_id", userId);
      if (error) throw error;
      toast({ title:"Recovery info saved" });
      navigate("/home-office");
    } catch (err: any) {
      toast({ title:"Couldn't save", description: err.message, variant:"destructive" });
    } finally {
      setLoading(false);
    }
  };

  const questionOptions = (exclude: string) =>
    SECURITY_QUESTIONS.filter((q) => q !== exclude);

  return (
    <AuthLayout>
      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={submit}
        className="space-y-5"
      >
        <div>
          <AuthEyebrow>Account Recovery Setup</AuthEyebrow>
          <AuthHeading title="Secure your account.">
            If you ever get locked out, we'll verify your identity with the info below. Please enter your <span className="font-medium text-foreground">correct birthdate</span> as this will be used in password recovery.
          </AuthHeading>
        </div>

        <div>
          <label className={authLabel}>Birthdate</label>
          <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className={authInput} required />
        </div>

        <div>
          <label className={authLabel}>Phone number</label>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={authInput} placeholder="(555) 555-5555" required />
        </div>

        <div>
          <label className={authLabel}>Security Question 1</label>
          <select value={q1} onChange={(e) => setQ1(e.target.value)} className={authInput} required>
            <option value="">Select a question…</option>
            {questionOptions(q2).map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
          <input value={a1} onChange={(e) => setA1(e.target.value)} className={`${authInput} mt-2`} placeholder="Your answer" required />
        </div>

        <div>
          <label className={authLabel}>Security Question 2</label>
          <select value={q2} onChange={(e) => setQ2(e.target.value)} className={authInput} required>
            <option value="">Select a question…</option>
            {questionOptions(q1).map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
          <input value={a2} onChange={(e) => setA2(e.target.value)} className={`${authInput} mt-2`} placeholder="Your answer" required />
        </div>

        <button type="submit" disabled={loading} className={authButton}>
          {loading ?"Saving..." :"Save & Continue"}
        </button>
        <p className="text-xs text-muted-foreground text-center">
          Answers are hashed before storage.
        </p>
      </motion.form>
    </AuthLayout>
  );
};

export default HomeOfficeRecoverySetup;