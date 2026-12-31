import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AuthLayout, { authButton, AuthHeading, AuthNote, noQuestions, QuestionFields, questionErrors } from "@/components/home-office/AuthLayout";
import { Field, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/home-office";
import { hashAnswer } from "@/lib/security-questions";

const HomeOfficeRecoverySetup = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
  const [questions, setQuestions] = useState(noQuestions);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        navigate("/home-office/login");
        return;
      }
      const id = data.user.id;
      supabase
        .from("profiles")
        .select("birthdate, phone, security_question_1, security_question_2, recovery_setup_complete")
        .eq("user_id", id)
        .maybeSingle()
        .then(({ data: p }) => {
          if (p?.birthdate) setBirthdate(p.birthdate);
          if (p?.phone) setPhone(p.phone);
          setQuestions((q) => ({ ...q, q1: p?.security_question_1 ?? "", q2: p?.security_question_2 ?? "" }));
          setUserId(id);
        });
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    const next: Record<string, string> = questionErrors(questions);
    if (!birthdate) next.birthdate = "Please pick your birthday.";
    if (!phone.trim()) next.phone = "Please type your phone number.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      const [h1, h2] = await Promise.all([hashAnswer(questions.a1), hashAnswer(questions.a2)]);
      const { error } = await supabase
        .from("profiles")
        .update({
          birthdate,
          phone: phone.trim(),
          security_question_1: questions.q1,
          security_answer_1_hash: h1,
          security_question_2: questions.q2,
          security_answer_2_hash: h2,
          recovery_setup_complete: true,
        })
        .eq("user_id", userId);
      if (error) throw error;
      navigate("/home-office");
    } catch (err) {
      setErrors({ form: friendlyError(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <AuthHeading title="Keep your account safe">If you ever forget your password, we ask you these things to make sure it is you.</AuthHeading>
      {!userId ? (
        <div role="status" aria-label="Loading your details" className="grid gap-5">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-12" />)}</div>
      ) : (
        <form noValidate onSubmit={submit} className="grid gap-5">
          <Field label="Your birthday" error={errors.birthdate} hint="Use your real birthday. You will need it if you forget your password.">{(p) => <input {...p} type="date" autoComplete="bday" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className={inputCls} />}</Field>
          <Field label="Your phone number" error={errors.phone}>{(p) => <input {...p} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />}</Field>
          <QuestionFields value={questions} onChange={setQuestions} errors={errors} />
          <p className="text-base text-foreground/70">Your answers are scrambled before they are saved, so nobody can read them.</p>
          <AuthNote>{errors.form}</AuthNote>
          <Button type="submit" variant="ink" className={authButton} disabled={loading}>{loading ? "Saving…" : "Save and continue"}</Button>
        </form>
      )}
    </AuthLayout>
  );
};

export default HomeOfficeRecoverySetup;
