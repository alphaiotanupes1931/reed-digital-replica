import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, must, useAccount, useSave } from "@/hooks/use-home-office";
import { forgetDrafts } from "@/lib/note-autosave";
import { removeFiles } from "@/lib/files";
import { friendlyError } from "@/lib/home-office";
import { FormDialog, Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

type Table =
  | "daily_notes" | "invoices" | "monthly_bills" | "extra_income" | "planner_tasks" | "goals" | "clients" | "tax_income_entries" | "tax_expenses" | "tax_mileage_entries"
  | "tax_reminders" | "tax_w2_documents" | "tax_w2_entries" | "bank_transactions" | "plaid_items" | "month_closes" | "accountant_settings" | "system_notifications"
  | "estimates" | "client_messages" | "client_questions" | "client_files";
interface Section { key: string; name: string; what: string; note?: string; side?: "personal" | "business"; tables: [Table, string, string][] }

const SECTIONS: Section[] = [
  { key: "notes", name: "Notes", what: "all of your notes", tables: [["daily_notes", "note", "notes"]] },
  { key: "invoices", name: "Invoices", what: "every invoice and estimate, paid or not", tables: [["invoices", "invoice", "invoices"], ["estimates", "estimate", "estimates"]],
    note: "Links you sent to clients will stop working. New invoices start again at number 1. Money already earned stays in Taxes. This does not stop a client's monthly card payments." },
  { key: "personal_bills", name: "Personal Bill Tracker", what: "all personal bills and income, for every month", side: "personal", tables: [["monthly_bills", "bill", "bills"], ["extra_income", "other entry", "other entries"]], note: "Your Business Bill Tracker is not touched." },
  { key: "business_bills", name: "Business Bill Tracker", what: "all business income and expenses, for every month", side: "business", tables: [["extra_income", "income or expense entry", "income or expense entries"], ["monthly_bills", "expense moved from Personal", "expenses moved from Personal"]], note: "Your Personal Bill Tracker is not touched." },
  { key: "planner", name: "Daily Planner", what: "all tasks and goals, for every day", tables: [["planner_tasks", "task", "tasks"], ["goals", "goal", "goals"]] },
  { key: "clients", name: "Clients", what: "your client list, with their projects, contracts, messages, files and private notes", tables: [["clients", "client", "clients"], ["client_messages", "message", "messages"], ["client_questions", "question", "questions"], ["client_files", "file", "files"]],
    note: "The pages you gave clients will stop working. Invoices and estimates are not touched, so each one keeps its client's name, email and address." },
  { key: "taxes", name: "Taxes", what: "all tax income, expenses, miles, reminders and W-2 files, for every year",
    tables: [["tax_income_entries", "income entry", "income entries"], ["tax_expenses", "expense", "expenses"], ["tax_mileage_entries", "trip", "trips"], ["tax_reminders", "reminder", "reminders"], ["tax_w2_documents", "W-2 file", "W-2 files"], ["tax_w2_entries", "W-2 entry", "W-2 entries"]],
    note: "Stripe will be disconnected from Taxes, and income from invoices already paid won't be added again. The invoices themselves stay." },
  { key: "accounting", name: "My Accountant and Bank", what: "your connected banks, their transactions, and your accountant's link", tables: [["plaid_items", "bank", "banks"], ["bank_transactions", "transaction", "transactions"], ["month_closes", "finished month", "finished months"], ["accountant_settings", "link for your accountant", "links for your accountant"]], note: "Your accountant's link and passcode will stop working. Your real bank account is not affected." },
  { key: "messages", name: "Updates", what: "everything in the Updates list at the top of the page", tables: [["system_notifications", "update", "updates"]], note: "Messages with your clients are not touched." },
];

async function count(table: Table, userId: string, side?: string) {
  let q = supabase.from(table).select("id", { count: "exact", head: true }).eq((table === "system_notifications" ? "user_id" : "owner_user_id") as "id", userId);
  if (side) q = q.eq("side" as "id", side);
  if (table === "accountant_settings") q = q.not("share_token" as "id", "is", null);
  if (table === "clients") q = q.is("removed_at" as "id", null);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

async function wipe(section: Section, userId: string) {
  if (section.key === "taxes") {
    // Files first: once their records are gone there is nothing left that says where they are.
    const files = await must(supabase.from("tax_w2_documents").select("file_path").eq("owner_user_id", userId));
    if (files?.length) {
      const { error } = await supabase.storage.from("w2-forms").remove(files.map((f) => f.file_path));
      if (error) throw error;
    }
  }
  // Photos and files go once nothing points at them any more, so a failed reset never leaves a broken link.
  const paths: (string | null)[] = [];
  const photos = async (table: "monthly_bills" | "extra_income" | "tax_expenses", side?: string) => {
    let q = supabase.from(table).select("receipt_path").eq("owner_user_id", userId).not("receipt_path", "is", null);
    if (side) q = q.eq("side" as "receipt_path", side);
    paths.push(...((await must(q)) ?? []).map((r) => r.receipt_path));
  };
  if (section.side) await Promise.all([photos("monthly_bills", section.side), photos("extra_income", section.side)]);
  if (section.key === "taxes") await photos("tax_expenses");
  if (section.key === "clients") paths.push(...((await must(supabase.from("client_files").select("path").eq("owner_user_id", userId))) ?? []).map((f) => f.path));
  if (section.key === "accounting") {
    const banks = await must(supabase.from("plaid_items").select("id").eq("owner_user_id", userId));
    for (const b of banks ?? []) await callFunction("plaid", { action: "disconnect", id: b.id });
  }
  await must(supabase.rpc("reset_section", { _section: section.key, _tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York" }));
  await removeFiles(paths);
  if (section.key === "notes") forgetDrafts(userId);
}

export default function ResetSections() {
  const [asking, setAsking] = useState<Section | null>(null);
  return (
    <Panel flush title="Start a section over" description="Reset clears everything saved in one section. The other sections stay the same.">
      <ul className="divide-y divide-border">
        {SECTIONS.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-4 px-5 py-4 md:px-7">
            <span className="text-lg font-medium">{s.name}</span>
            <Button variant="soft" aria-label={`Reset ${s.name}`} onClick={() => setAsking(s)}>Reset</Button>
          </li>
        ))}
      </ul>
      {asking && <ResetDialog key={asking.key} section={asking} onClose={() => setAsking(null)} />}
    </Panel>
  );
}

function ResetDialog({ section, onClose }: { section: Section; onClose: () => void }) {
  const { userId } = useAccount();
  const qc = useQueryClient();
  const [sure, setSure] = useState(false);
  const counts = useQuery({
    queryKey: ["reset-count", userId, section.key], gcTime: 0,
    queryFn: async () => (await Promise.all(section.tables.map(async ([t, one, many]) => { const n = await count(t, userId, section.side); return n ? `${n} ${n === 1 ? one : many}` : ""; }))).filter(Boolean),
  });
  const reset = useSave(() => wipe(section, userId), {
    success: `${section.name} is now empty`,
    onSuccess: async () => { onClose(); if (section.key === "taxes") await qc.invalidateQueries({ queryKey: ["account"] }); },
  });
  const empty = counts.data?.length === 0;
  return (
    <FormDialog open onOpenChange={(o) => !o && !reset.isPending && onClose()} title={sure ? "Are you completely sure?" : `Reset ${section.name}?`}
      description={sure ? `Last chance: ${section.what} will be deleted for good.` : `Warning: this deletes ${section.what}. It cannot be undone.`}>
      {/* Both steps show the same thing above the buttons, so a second press where "Continue" was lands on "No". */}
      {counts.isError ? <p role="alert" className="text-base text-destructive">{friendlyError(counts.error)}</p> : counts.isPending ? <p role="status" className="text-base">Checking what is saved…</p> : empty ? <p className="text-lg">There is nothing saved here to delete.</p> : (
        <div className="rounded-md border border-destructive/40 p-4 text-lg">
          <p className="font-medium">This will be deleted:</p>
          <ul className="mt-1 list-disc pl-6">{counts.data.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
      {section.note && <p className="text-base text-foreground/70">{section.note}</p>}
      {!sure ? (
        <div className="mt-2 grid gap-3">
          {!empty && <Button type="button" variant="soft" className="border-destructive text-destructive hover:border-destructive" disabled={!counts.data} onClick={() => setSure(true)}>Continue</Button>}
          <Button type="button" variant="ink" onClick={onClose}>{empty ? "Close" : "Cancel, keep everything"}</Button>
        </div>
      ) : (
        <div className="mt-2 grid gap-3">
          <Button type="button" variant="ink" disabled={reset.isPending} onClick={(e) => { if (e.detail < 2) onClose(); }}>No, keep everything</Button>
          <Button type="button" variant="soft" className="border-destructive bg-destructive text-destructive-foreground hover:border-destructive" disabled={reset.isPending} onClick={(e) => { if (e.detail < 2) reset.mutate(); }}>{reset.isPending ? "Deleting…" : `Yes, delete my ${section.name}`}</Button>
        </div>
      )}
    </FormDialog>
  );
}
