import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import AuthLayout, { authButton, AuthHeader, AuthHeading, useStillPage } from "@/components/home-office/AuthLayout";
import { Field, inputCls, Panel, Stat } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { deliverFile, makeSpreadsheet } from "@/lib/files";
import { formatDate, formatMoney, friendlyError } from "@/lib/home-office";
import { reportPdf } from "@/lib/pdf";
import { yearReport, yearSheets } from "@/lib/taxes";
import { cn } from "@/lib/utils";

interface BusinessEntry { id: string; name: string; price: number; recurring: boolean; due_date: string | null }

interface ViewData {
  published: boolean;
  sections: { bills: boolean; invoices: boolean; writeoffs: boolean; notes: boolean; taxes?: boolean };
  owner: { full_name: string | null; business_name: string | null } | null;
  bills?: Array<{ id: string; company_name: string; price: number; notes: string | null }>;
  business?: { income: BusinessEntry[]; expenses: BusinessEntry[] };
  invoices?: Array<{ id: string; amount: number; status: string; paid_at: string | null; created_at: string; description: string | null }>;
  notes?: Array<{ id: string; title?: string | null; content: string; note_type: string; note_date: string }>;
  writeoffs?: Array<{ id: string; name: string; merchant_name: string | null; amount: number; category: string | null; txn_date: string }>;
  taxes?: {
    income: Array<{ id: string; entry_date: string; source: string; amount: number; notes: string | null; invoice_id: string | null; date_precision?:"day" |"month" }>;
    w2_documents: Array<{ id: string; year: number; employer: string; file_name: string; mime_type: string | null; size_bytes: number | null; notes: string | null; download_url: string | null; created_at: string }>;
    expenses: Array<{ id: string; entry_date: string; category: string; description: string; amount: number; receipt_note: string | null }>;
    mileage: Array<{ id: string; entry_date: string; purpose: string; miles: number; gas_amount: number; vehicle: string | null }>;
    reminders: Array<{ id: string; title: string; amount: number; due_date: string | null; paid: boolean; notes: string | null }>;
  };
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const fmt = (n: number) => formatMoney(Number(n || 0));

const AccountantView = () => {
  const { token } = useParams<{ token: string }>();
  const [passcode, setPasscode] = useState("");
  const [data, setData] = useState<ViewData | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  useStillPage();

  const open = useCallback(async (code: string) => {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/accountant-view`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` },
        body: JSON.stringify({ token, passcode: code }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) throw new Error(json?.error ?? "");
      setData(json);
      sessionStorage.setItem(`acc-${token}`, code);
    } catch (e) {
      setError(friendlyError(e));
    }
    setSubmitting(false);
  }, [token]);

  useEffect(() => {
    const saved = token ? sessionStorage.getItem(`acc-${token}`) : null;
    if (saved) { setPasscode(saved); open(saved); }
  }, [token, open]);

  if (!data) return (
    <AuthLayout>
      <AuthHeading eyebrow="For accountants" title="Type the passcode">Your client gave you a passcode with 6 numbers.</AuthHeading>
      <form noValidate className="grid gap-5" onSubmit={(e: FormEvent) => { e.preventDefault(); if (passcode.length < 6) setError("The passcode has 6 numbers. Please check it."); else open(passcode); }}>
        <Field label="Passcode" error={error}>{(p) => <input {...p} type="text" inputMode="numeric" autoComplete="off" maxLength={6} value={passcode} onChange={(e) => setPasscode(e.target.value.replace(/\D/g, ""))} className={cn(inputCls, "h-16 text-center text-3xl tracking-[0.3em]")} autoFocus />}</Field>
        <Button type="submit" variant="ink" className={authButton} disabled={submitting}>{submitting ? "Opening…" : "See the records"}</Button>
      </form>
    </AuthLayout>
  );

  const ownerName = data.owner?.business_name || data.owner?.full_name || "Your client";
  const bills = data.bills ?? [], notes = data.notes ?? [], writeoffs = data.writeoffs ?? [];
  const paidInvoices = (data.invoices ?? []).filter((i) => i.status === "paid");
  const total = (rows: number[]) => fmt(rows.reduce((s, n) => s + Number(n || 0), 0));

  return (
    <div className="min-h-screen bg-background">
      <AuthHeader />
      <main className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6 md:pt-14">
        <p className="mb-3 text-sm uppercase tracking-[0.2em] text-foreground/70">Shared records</p>
        <h1 className="break-words text-3xl font-medium tracking-tight md:text-4xl">{ownerName}</h1>
        <p className="mb-8 mt-3 text-lg text-foreground/70">You can look at these records but not change them. You only see what your client chose to share.</p>
        <div className="grid gap-6">
          {data.sections.taxes && data.taxes && <TaxesSection taxes={data.taxes} name={ownerName} />}
          {data.sections.invoices && <Rows title="Paid invoices" total={total(paidInvoices.map((i) => i.amount))} rows={paidInvoices.map((i) => ({ id: i.id, name: i.description || "Invoice", detail: i.paid_at && `Paid ${formatDate(i.paid_at)}`, amount: fmt(i.amount) }))} />}
          {data.sections.bills && data.business && ([["Business income", data.business.income], ["Business expenses", data.business.expenses]] as const).map(([title, rows]) => (
            <Rows key={title} title={title} rows={rows.map((r) => ({ id: r.id, name: r.name, detail: r.recurring ? "Every month" : r.due_date ? formatDate(r.due_date) : "One time", amount: fmt(r.price) }))} />
          ))}
          {data.sections.bills && <Rows title="Personal bills" total={`${total(bills.map((b) => b.price))} a month`} rows={bills.map((b) => ({ id: b.id, name: b.company_name, amount: fmt(b.price) }))} />}
          {data.sections.writeoffs && <Rows title="Business spending from the bank" total={total(writeoffs.map((w) => w.amount))} rows={writeoffs.map((w) => ({ id: w.id, name: w.merchant_name || w.name, detail: formatDate(w.txn_date), amount: fmt(w.amount) }))} />}
          {data.sections.notes && notes.length > 0 && (
            <Panel flush title="Notes"><ul className="divide-y divide-border">{notes.map((n) => (
              <li key={n.id} className="px-5 py-4 text-lg md:px-7"><p className="text-base text-foreground/70">{formatDate(n.note_date)}</p>{n.title && <p className="break-words font-medium">{n.title}</p>}<p className="whitespace-pre-wrap break-words">{n.content}</p></li>
            ))}</ul></Panel>
          )}
        </div>
      </main>
    </div>
  );
};

export default AccountantView;

interface Row { id: string; name: string; detail?: ReactNode; amount?: ReactNode }
/** One list of records. Everything stacks on a phone, so nothing is cut off. */
const Rows = ({ title, total, rows, action }: { title: string; total?: string; rows: Row[]; action?: ReactNode }) => (
  <Panel flush title={title} description={rows.length ? [total, rows.length === 1 ? "1 item" : `${rows.length} items`].filter(Boolean).join(" · ") : undefined} action={rows.length ? action : undefined}>
    {rows.length === 0 ? <p className="px-5 py-6 text-lg text-foreground/70 md:px-7">Nothing here yet.</p> : (
      <ul className="divide-y divide-border">{rows.map((r) => (
        <li key={r.id} className="flex items-start justify-between gap-4 px-5 py-4 text-lg md:px-7">
          <span className="min-w-0"><span className="block break-words">{r.name}</span>{r.detail && <span className="block break-words text-base text-foreground/70">{r.detail}</span>}</span>
          <span className="shrink-0 font-medium tabular-nums">{r.amount}</span>
        </li>
      ))}</ul>
    )}
  </Panel>
);

function exportCSV(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ?"" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join("\n");
  const blob = new Blob([csv], { type:"text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

function TaxesSection({ taxes, name }: { taxes: NonNullable<ViewData["taxes"]>; name: string }) {
  const year = new Date().getFullYear();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const keep = async (y: number, pdf: boolean) => {
    setBusy(true);
    setFailed(false);
    try {
      if (pdf) await deliverFile(await reportPdf(yearReport(taxes, String(y), name)), `${y} tax records.pdf`);
      else await deliverFile(await makeSpreadsheet(yearSheets(taxes, String(y))), `${y} tax records.xlsx`);
    } catch (e) { console.error("Year file failed:", e); setFailed(true); }
    setBusy(false);
  };
  const ytdIncome = taxes.income.filter((i) => i.entry_date?.startsWith(String(year))).reduce((s, i) => s + Number(i.amount), 0);
  const w2Count = taxes.w2_documents.filter((w) => w.year === year).length;
  const ytdExp = taxes.expenses.filter((e) => e.entry_date?.startsWith(String(year))).reduce((s, e) => s + Number(e.amount), 0);
  const ytdMiles = taxes.mileage.filter((m) => m.entry_date?.startsWith(String(year))).reduce((s, m) => s + Number(m.miles), 0);
  const ytdGas = taxes.mileage.filter((m) => m.entry_date?.startsWith(String(year))).reduce((s, m) => s + Number(m.gas_amount), 0);

  const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");
  const csv = (file: string, rows: Record<string, unknown>[]) => <Button variant="soft" onClick={() => exportCSV(file, rows)}>Save list</Button>;
  return (
    <>
      <Panel title="Tax records" description="Save a whole year in one file.">
        <div className="flex flex-wrap gap-2">
          {[year, year - 1].flatMap((y) => [true, false].map((pdf) => <Button key={`${y}${pdf}`} variant="soft" disabled={busy} onClick={() => keep(y, pdf)}>{y} {pdf ? "PDF" : "Excel"}</Button>))}
        </div>
        {failed && <p role="alert" className="mt-3 text-base text-destructive">The file didn't save. Please try again.</p>}
      </Panel>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label={`Business income ${year}`} value={fmt(ytdIncome)} />
        <Stat label={`Expenses ${year}`} value={fmt(ytdExp)} />
        <Stat label={`Miles driven ${year}`} value={`${ytdMiles.toFixed(0)} miles`} detail={`Gas ${fmt(ytdGas)}`} />
      </div>
      <Rows title="Business income by date" action={csv("business-income.csv", taxes.income)} rows={taxes.income.map((r) => ({ id: r.id, name: r.source, detail: list(r.date_precision === "month" ? formatDate(r.entry_date, { month: "long", year: "numeric" }) : formatDate(r.entry_date), r.invoice_id && "From an invoice"), amount: fmt(r.amount) }))} />
      <Rows title="Expenses" action={csv("expenses.csv", taxes.expenses)} rows={taxes.expenses.map((r) => ({ id: r.id, name: r.description || r.category, detail: list(formatDate(r.entry_date), r.category), amount: fmt(r.amount) }))} />
      <Rows title="Miles and gas" action={csv("mileage.csv", taxes.mileage)} rows={taxes.mileage.map((r) => ({ id: r.id, name: r.purpose, detail: list(formatDate(r.entry_date), r.vehicle, `Gas ${fmt(r.gas_amount)}`), amount: `${Number(r.miles).toFixed(1)} miles` }))} />
      <Rows title="W-2 forms" total={w2Count ? `${w2Count} for ${year}` : undefined} action={csv("w2-documents.csv", taxes.w2_documents as unknown as Record<string, unknown>[])} rows={taxes.w2_documents.map((r) => ({ id: r.id, name: r.employer, detail: list(String(r.year), r.file_name, r.notes), amount: r.download_url ? <Button variant="soft" asChild><a href={r.download_url} target="_blank" rel="noreferrer" aria-label={`Open the W-2 from ${r.employer}`}>Open</a></Button> : <span className="text-base font-normal text-foreground/70">No file</span> }))} />
      <Rows title="Tax reminders" action={csv("reminders.csv", taxes.reminders)} rows={taxes.reminders.map((r) => ({ id: r.id, name: r.title, detail: list(r.due_date ? `Due ${formatDate(r.due_date)}` : "No date", r.paid && "Paid"), amount: fmt(r.amount) }))} />
    </>
  );
}
