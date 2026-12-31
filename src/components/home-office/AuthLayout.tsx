import { ReactNode, useEffect, useState } from "react";
import BrandLockup from "@/components/BrandLockup";
import { Choice, Field, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { PASSWORD_RULES } from "@/lib/auth-errors";
import { SECURITY_QUESTIONS } from "@/lib/security-questions";
import { cn } from "@/lib/utils";

/** The screens around the Home Office (sign-in, setup, recovery, the accountant passcode) use its boxes, buttons and stillness. */
export const authButton = "h-14 w-full text-lg";

export const AuthHeading = ({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) => (
  <div className="mb-8 text-center">
    {eyebrow && <p className="mb-3 text-sm uppercase tracking-[0.2em] text-foreground/70">{eyebrow}</p>}
    <h1 className="text-balance text-3xl font-medium leading-tight tracking-tight md:text-4xl">{title}</h1>
    {children && <p className="mt-3 text-lg text-foreground/70">{children}</p>}
  </div>
);

/** A message above the button: what went wrong, or what just worked. */
export const AuthNote = ({ good, children }: { good?: boolean; children?: ReactNode }) =>
  children ? <p role={good ? "status" : "alert"} className={cn("rounded-md border p-4 text-base leading-relaxed", good ? "border-success/40 text-foreground" : "border-destructive/40 text-destructive")}>{children}</p> : null;

export function PasswordField({ label, value, onChange, error, isNew, rules }: { label: string; value: string; onChange: (v: string) => void; error?: string; isNew?: boolean; rules?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Field label={label} error={error}>
        {(p) => (
          <div className="flex gap-2">
            <input {...p} type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} autoComplete={isNew ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} />
            <Button type="button" variant="soft" className="shrink-0" aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</Button>
          </div>
        )}
      </Field>
      {rules && (
        <ul aria-label="Your password needs" className="mt-3 grid gap-1 text-base sm:grid-cols-2">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return <li key={r.label} className={ok ? "font-medium text-success" : "text-foreground/70"}>{r.label}{ok && ", done"}</li>;
          })}
        </ul>
      )}
    </div>
  );
}

export interface Questions { q1: string; a1: string; q2: string; a2: string }
export const noQuestions: Questions = { q1: "", a1: "", q2: "", a2: "" };
export function questionErrors({ q1, a1, q2, a2 }: Questions) {
  const e: Partial<Record<keyof Questions, string>> = {};
  if (!q1) e.q1 = "Please pick a question.";
  if (!a1.trim()) e.a1 = "Please type your answer.";
  if (!q2) e.q2 = "Please pick a question.";
  if (!a2.trim()) e.a2 = "Please type your answer.";
  return e;
}
/** The two questions that prove who someone is when they forget their password. The same one can't be picked twice. */
export const QuestionFields = ({ value, onChange, errors }: { value: Questions; onChange: (v: Questions) => void; errors: Partial<Record<keyof Questions, string>> }) => (
  <>
    {([["First", "q1", "a1", "q2"], ["Second", "q2", "a2", "q1"]] as const).map(([name, q, a, other]) => (
      <div key={q} className="grid gap-4">
        <Field label={`${name} question`} error={errors[q]}>{(p) => <Choice {...p} value={value[q]} placeholder="Pick a question" options={SECURITY_QUESTIONS.filter((x) => x !== value[other])} onChange={(v) => onChange({ ...value, [q]: v })} />}</Field>
        <Field label={`${name} answer`} error={errors[a]}>{(p) => <input {...p} value={value[a]} autoComplete="off" onChange={(e) => onChange({ ...value, [a]: e.target.value })} className={inputCls} />}</Field>
      </div>
    ))}
  </>
);

/** Screens outside the signed-in shell that share its stillness: nothing slides, fades or pulses. */
export function useStillPage() {
  useEffect(() => {
    document.body.classList.add("home-office-shell");
    return () => document.body.classList.remove("home-office-shell");
  }, []);
}

export const AuthHeader = ({ label = "Home Office" }: { label?: string }) => (
  <header data-auth-header className="border-b border-border bg-background">
    <div className="container mx-auto flex items-center justify-between gap-4 py-4 md:py-5">
      <BrandLockup />
      <span className="text-right text-base font-medium">{label}</span>
    </div>
  </header>
);

export default function AuthLayout({ children }: { children: ReactNode }) {
  useStillPage();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AuthHeader />
      <main className="flex flex-1 justify-center px-5 pb-20 pt-10 md:pt-20">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}
