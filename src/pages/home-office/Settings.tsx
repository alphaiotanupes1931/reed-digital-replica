import { FormEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { must, Profile, useAccount, useSave } from "@/hooks/use-home-office";
import { isEmail } from "@/lib/home-office";
import { SECURITY_QUESTIONS, hashAnswer } from "@/lib/security-questions";
import { areaCls, Choice, Field, inputCls, PageHeader, Panel, tickCls, useUnsavedGuard } from "@/components/home-office/ui";
import ExportData from "@/components/home-office/ExportData";
import ResetSections from "@/components/home-office/ResetSections";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

/** Shrinks a logo in the browser so it can travel with every invoice. */
async function readLogo(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use a PNG, JPG or WebP image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Use an image smaller than 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("That image couldn't be read. Try another file."); });
    const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.9);
    if (data.length > 600_000) throw new Error("That logo is too detailed. Try a simpler or smaller image.");
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function useProfileSave(success: string, onSuccess?: () => void) {
  const { userId } = useAccount();
  const qc = useQueryClient();
  return useSave(async (patch: TablesUpdate<"profiles">) => {
    await must(supabase.from("profiles").update(patch).eq("user_id", userId).select("user_id").single());
    await qc.invalidateQueries({ queryKey: ["account"] });
  }, { success, onSuccess });
}

export default function Settings() {
  const { profile, isAccountant } = useAccount();
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  useUnsavedGuard(Object.values(dirty).some(Boolean));
  const mark = (k: string) => (v: boolean) => setDirty((d) => (d[k] === v ? d : { ...d, [k]: v }));
  if (!profile) return null;
  return (
    <>
      <PageHeader title="Settings" description={isAccountant ? "Your name and password." : "Your business details, how clients pay you, and your password."} />
      <div className="grid max-w-3xl gap-8">
        <Business profile={profile} simple={isAccountant} onDirty={mark("business")} />
        {!isAccountant && <PaymentMethods profile={profile} onDirty={mark("payments")} />}
        <Recovery profile={profile} onDirty={mark("recovery")} />
        <Password onDirty={mark("password")} />
        {!isAccountant && <ExportData />}
        {!isAccountant && <ResetSections />}
      </div>
    </>
  );
}

function Business({ profile, simple, onDirty }: { profile: Profile; simple: boolean; onDirty: (d: boolean) => void }) {
  const { email } = useAccount();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: profile.full_name ?? "", business_name: profile.business_name ?? "", business_email: profile.business_email ?? "",
    business_phone: profile.business_phone ?? "", business_address: profile.business_address ?? "", logo_url: profile.logo_url ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useProfileSave("Business details saved", () => onDirty(false));
  const change = (patch: Partial<typeof form>) => { onDirty(true); setForm((f) => ({ ...f, ...patch })); };
  const bind = (k: keyof typeof form) => ({ value: form[k], onChange: (e: { target: { value: string } }) => change({ [k]: e.target.value }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.full_name.trim()) next.full_name = "Enter your name.";
    if (!simple && !form.business_name.trim()) next.business_name = "Enter the name clients should see.";
    if (form.business_email.trim() && !isEmail(form.business_email)) next.business_email = "Enter a valid email address.";
    setErrors(next);
    if (!Object.keys(next).length) save.mutate(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])));
  };
  return (
    <Panel title={simple ? "About you" : "My business details"} description={simple ? undefined : "These show at the top of every invoice you send."}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!simple && (
          <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
            <div className="flex h-20 w-40 items-center justify-center rounded-md border border-border bg-background p-3">
              {form.logo_url ? <img src={form.logo_url} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <span className="text-base text-foreground/70">No logo</span>}
            </div>
            <div>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose a logo" className="sr-only" tabIndex={-1} onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try { change({ logo_url: await readLogo(f) }); setErrors((x) => ({ ...x, logo: "" })); } catch (err) { setErrors((x) => ({ ...x, logo: (err as Error).message })); }
              }} />
              <div className="flex gap-2"><Button type="button" variant="soft" onClick={() => file.current?.click()}>{form.logo_url ? "Change my logo" : "Add my logo"}</Button>{form.logo_url && <Button type="button" variant="quiet" onClick={() => change({ logo_url: "" })}>Remove</Button>}</div>
              <p className={`mt-2 text-base ${errors.logo ? "text-destructive" : "text-foreground/70"}`}>{errors.logo || "Pick a picture of your logo."}</p>
            </div>
          </div>
        )}
        {!simple && <Field label="Business name" error={errors.business_name} className="sm:col-span-2">{(p) => <input {...p} {...bind("business_name")} maxLength={120} className={inputCls} />}</Field>}
        <Field label="Your name" error={errors.full_name}>{(p) => <input {...p} {...bind("full_name")} maxLength={120} autoComplete="name" className={inputCls} />}</Field>
        <Field label="Email you sign in with" hint="Need to change this? Write to us from Get Help.">{(p) => <input {...p} value={email} readOnly className={`${inputCls} bg-muted text-foreground/70`} />}</Field>
        {!simple && (
          <>
            <Field label="Business email" optional error={errors.business_email}>{(p) => <input {...p} {...bind("business_email")} type="email" maxLength={255} className={inputCls} />}</Field>
            <Field label="Business phone" optional>{(p) => <input {...p} {...bind("business_phone")} type="tel" maxLength={40} className={inputCls} />}</Field>
            <Field label="Business address" optional className="sm:col-span-2">{(p) => <textarea {...p} {...bind("business_address")} rows={3} maxLength={400} className={areaCls} />}</Field>
          </>
        )}
        <div className="flex items-center justify-between gap-4 sm:col-span-2">
          <span className="text-base text-foreground/70">{profile.business_id && !simple ? `Your business number: ${profile.business_id}` : ""}</span>
          <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save my details"}</Button>
        </div>
      </form>
    </Panel>
  );
}

function PaymentMethods({ profile, onDirty }: { profile: Profile; onDirty: (d: boolean) => void }) {
  const cards = /reed digital group/i.test(profile.business_name ?? "");
  const [methods, setMethods] = useState<string[]>(profile.payment_methods ?? []);
  const [zelle, setZelle] = useState(profile.zelle_handle ?? "");
  const [cashapp, setCashapp] = useState(profile.cashapp_handle ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useProfileSave("Saved", () => onDirty(false));
  const toggle = (m: string, on: boolean) => { onDirty(true); setMethods((x) => (on ? [...x.filter((v) => v !== m), m] : x.filter((v) => v !== m))); };
  const options = [...(cards ? [["stripe", "Card"]] : []), ["zelle", "Zelle"], ["cashapp", "Cash App"]];
  return (
    <Panel title="How clients pay you" description="Your clients see these when they open an invoice.">
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (methods.includes("zelle") && !zelle.trim()) next.zelle = "Enter the email or phone linked to Zelle.";
        if (methods.includes("cashapp") && !cashapp.trim()) next.cashapp = "Type your Cash App name.";
        setErrors(next);
        if (!Object.keys(next).length) save.mutate({ payment_methods: methods, zelle_handle: zelle.trim() || null, cashapp_handle: cashapp.trim() || null });
      }}>
        <div className="flex flex-wrap gap-x-7 gap-y-3 text-base sm:col-span-2">
          {options.map(([value, label]) => <label key={value} className="flex items-center gap-3"><Checkbox className={tickCls} checked={methods.includes(value)} onCheckedChange={(v) => toggle(value, v === true)} />{label}</label>)}
        </div>
        {methods.includes("zelle") && <Field label="Zelle email or phone" error={errors.zelle}>{(p) => <input {...p} value={zelle} maxLength={120} onChange={(e) => { onDirty(true); setZelle(e.target.value); }} className={inputCls} />}</Field>}
        {methods.includes("cashapp") && <Field label="Your Cash App name (starts with $)" error={errors.cashapp}>{(p) => <input {...p} value={cashapp} maxLength={60} onChange={(e) => { onDirty(true); setCashapp(e.target.value); }} className={inputCls} />}</Field>}
        <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button></div>
      </form>
    </Panel>
  );
}

function Recovery({ profile, onDirty }: { profile: Profile; onDirty: (d: boolean) => void }) {
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [q1, setQ1] = useState(profile.security_question_1 ?? SECURITY_QUESTIONS[0]);
  const [q2, setQ2] = useState(profile.security_question_2 ?? SECURITY_QUESTIONS[1]);
  const [a1, setA1] = useState("");
  const [a2, setA2] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useProfileSave("Saved", () => { onDirty(false); setA1(""); setA2(""); });
  const edit = (fn: (v: string) => void) => (v: string) => { onDirty(true); fn(v); };
  return (
    <Panel title="If you forget your password" description="We ask these questions to make sure it is really you.">
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (q1 === q2) next.q2 = "Choose two different questions.";
        if (q1 !== profile.security_question_1 && !a1.trim()) next.a1 = "Answer the new question.";
        if (q2 !== profile.security_question_2 && !a2.trim()) next.a2 = "Answer the new question.";
        setErrors(next);
        if (Object.keys(next).length) return;
        save.mutate({
          phone: phone.trim() || null, security_question_1: q1, security_question_2: q2,
          ...(a1.trim() ? { security_answer_1_hash: await hashAnswer(a1) } : {}), ...(a2.trim() ? { security_answer_2_hash: await hashAnswer(a2) } : {}),
        });
      }}>
        <Field label="Your phone number" className="sm:col-span-2">{(p) => <input {...p} type="tel" value={phone} maxLength={40} onChange={(e) => edit(setPhone)(e.target.value)} className={inputCls} />}</Field>
        <Field label="First question">{(p) => <Choice {...p} value={q1} onChange={edit(setQ1)} options={SECURITY_QUESTIONS} />}</Field>
        <Field label="First answer" error={errors.a1} hint="Leave empty to keep your old answer.">{(p) => <input {...p} value={a1} autoComplete="off" onChange={(e) => edit(setA1)(e.target.value)} className={inputCls} />}</Field>
        <Field label="Second question" error={errors.q2}>{(p) => <Choice {...p} value={q2} onChange={edit(setQ2)} options={SECURITY_QUESTIONS} />}</Field>
        <Field label="Second answer" error={errors.a2} hint="Leave empty to keep your old answer.">{(p) => <input {...p} value={a2} autoComplete="off" onChange={(e) => edit(setA2)(e.target.value)} className={inputCls} />}</Field>
        <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button></div>
      </form>
    </Panel>
  );
}

function Password({ onDirty }: { onDirty: (d: boolean) => void }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSave(() => must(supabase.auth.updateUser({ password }) as unknown as Promise<{ data: unknown; error: unknown }>), { success: "Password changed", onSuccess: () => { setPassword(""); setAgain(""); onDirty(false); } });
  return (
    <Panel title="Change my password">
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        const strong = password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password);
        const next: Record<string, string> = {};
        if (!strong) next.password = "Use 8 or more characters with a capital letter, a number and a symbol.";
        if (strong && password !== again) next.again = "The passwords don't match.";
        setErrors(next);
        if (!Object.keys(next).length) save.mutate();
      }}>
        <Field label="New password" error={errors.password}>{(p) => <input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); onDirty(!!e.target.value); }} className={inputCls} />}</Field>
        <Field label="Type the new password again" error={errors.again}>{(p) => <input {...p} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={inputCls} />}</Field>
        <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : "Change my password"}</Button></div>
      </form>
    </Panel>
  );
}
