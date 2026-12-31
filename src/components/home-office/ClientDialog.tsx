import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Client, must, useAccount, useSave } from "@/hooks/use-home-office";
import { isEmail } from "@/lib/home-office";
import { areaCls, Field, FormDialog, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

const BLANK = { company_name: "", owner_name: "", email: "", phone: "", address: "", notes: "" };

export default function ClientDialog({ open, onOpenChange, client, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; client?: Client; onSaved?: (id: string) => void }) {
  const { userId } = useAccount();
  const [form, setForm] = useState(BLANK);
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    if (!open) return;
    setAttempted(false);
    setForm(client ? {
      company_name: client.company_name, owner_name: client.owner_name ?? "", email: client.email, phone: client.phone ?? "", address: client.address ?? "", notes: client.notes ?? "",
    } : BLANK);
  }, [open, client]);

  const save = useSave(async () => {
    const values = {
      company_name: form.company_name.trim(), owner_name: form.owner_name.trim() || null, email: form.email.trim().toLowerCase(),
      phone: form.phone.trim() || null, address: form.address.trim() || null, notes: form.notes.trim() || null,
    };
    // A client removed by a reset is brought back, so their earlier invoices belong to them again.
    const removed = client ? null : await must(supabase.from("clients").select("id").eq("owner_user_id", userId).eq("email", values.email).not("removed_at", "is", null).maybeSingle());
    const existing = client?.id ?? removed?.id;
    const row = existing
      ? await must(supabase.from("clients").update({ ...values, removed_at: null }).eq("id", existing).eq("owner_user_id", userId).select("id").single())
      : await must(supabase.from("clients").insert({ ...values, owner_user_id: userId }).select("id").single());
    return row!.id;
  }, { success: client ? "Changes saved" : "Client added", onSuccess: (id) => { onOpenChange(false); onSaved?.(id); } });

  const errors = attempted ? {
    company_name: form.company_name.trim() ? undefined : "Enter the client or business name.",
    email: isEmail(form.email) ? undefined : "Enter a valid email address.",
  } : {} as { company_name?: string; email?: string };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setAttempted(true);
    if (form.company_name.trim() && isEmail(form.email)) save.mutate();
  };
  const bind = (key: keyof typeof BLANK) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={client ? "Change client details" : "Add a client"} description="Their name, email and address go on their invoices.">
      <form onSubmit={submit} noValidate className="mt-2 grid gap-4 sm:grid-cols-2">
        <Field label="Client or business name" error={errors.company_name} className="sm:col-span-2">{(p) => <input {...p} {...bind("company_name")} maxLength={120} className={inputCls} autoFocus />}</Field>
        <Field label="Person's name" optional>{(p) => <input {...p} {...bind("owner_name")} maxLength={120} className={inputCls} />}</Field>
        <Field label="Phone" optional>{(p) => <input {...p} {...bind("phone")} type="tel" maxLength={40} className={inputCls} />}</Field>
        <Field label="Email" error={errors.email} hint="Your client uses this email to see their invoices." className="sm:col-span-2">{(p) => <input {...p} {...bind("email")} type="email" maxLength={255} className={inputCls} />}</Field>
        <Field label="Address" optional className="sm:col-span-2">{(p) => <textarea {...p} {...bind("address")} rows={2} maxLength={400} className={areaCls} />}</Field>
        <Field label="Private notes" optional hint="Only you can see these." className="sm:col-span-2">{(p) => <textarea {...p} {...bind("notes")} rows={2} maxLength={4000} className={areaCls} />}</Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="quiet" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="ink" disabled={save.isPending}>{save.isPending ? "Saving…" : client ? "Save" : "Save client"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
