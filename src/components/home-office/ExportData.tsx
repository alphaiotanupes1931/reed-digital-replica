import { supabase } from "@/integrations/supabase/client";
import { fetchAll, useAccount, useSave } from "@/hooks/use-home-office";
import { todayISO } from "@/lib/home-office";
import { Cell, deliverFile, makeSpreadsheet, Sheet } from "@/lib/files";
import { Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;
const items = (v: unknown) => (Array.isArray(v) ? v.map((i: Row) => `${i.quantity} x ${i.description} at $${i.unit_price}`).join("; ") : "");
const when = (key: string) => (r: Row) => (r[key] ? new Date(String(r[key])).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : null);
const yes = (v: unknown) => (v ? "Yes" : "No");
const client = (r: Row) => (r.clients as Row | null)?.company_name;

/** Every list the Home Office keeps: which table, and the plain columns to write. */
const LISTS: { table: string; name: string; select?: string; columns: [string, string | ((r: Row) => unknown)][] }[] = [
  { table: "clients", name: "Clients", columns: [["Name", "company_name"], ["Person", "owner_name"], ["Email", "email"], ["Phone", "phone"], ["Address", "address"], ["Private notes", "notes"], ["Project", "project_type"], ["Agreed work", "scope_of_work"], ["Contract", "contract_text"], ["Signed by", "contract_signed_name"]] },
  { table: "invoices", name: "Invoices", select: "*, clients(company_name)", columns: [["Number", "invoice_number"], ["Client", client], ["For", "service"], ["Lines", (r) => items(r.line_items)], ["Total", (r) => Number(r.plan_monthly_amount ?? r.price)], ["Paid so far", (r) => Number(r.amount_paid)], ["Date", "issue_date"], ["Due", "due_date"], ["Status", (r) => (r.status === "paid" ? "Paid" : r.status === "draft" ? "Not sent" : "Sent")], ["Paid on", when("paid_at")], ["Message", "message"]] },
  { table: "invoice_payments", name: "Part payments", select: "*, invoices(invoice_number)", columns: [["Invoice", (r) => (r.invoices as Row | null)?.invoice_number], ["Amount", (r) => Number(r.amount)], ["Paid on", "paid_on"]] },
  { table: "estimates", name: "Estimates", select: "*, clients(company_name)", columns: [["Number", "estimate_number"], ["Client", client], ["For", "service"], ["Lines", (r) => items(r.line_items)], ["Total", (r) => Number(r.price)], ["Date", "issue_date"], ["Good until", "valid_until"], ["Answer", "status"]] },
  { table: "client_messages", name: "Client messages", select: "*, clients(company_name)", columns: [["Client", client], ["From", (r) => (r.author === "owner" ? "You" : "Client")], ["Message", "body"], ["When", when("created_at")]] },
  { table: "client_questions", name: "Client questions", select: "*, clients(company_name)", columns: [["Client", client], ["Question", "question"], ["Answer", "answer"]] },
  { table: "monthly_bills", name: "Bills", columns: [["Tracker", "side"], ["Name", "company_name"], ["Amount", (r) => Number(r.price)], ["Kind", "category"], ["Due", "due_date"], ["Every month", (r) => yes(r.recurring)], ["Last month", "ends_on"], ["Why", (r) => [r.makes_money && "Makes money", r.saves_money && "Saves money", r.saves_time && "Saves time", r.need && "Need", r.other_reason].filter(Boolean).join(", ")], ["Notes", "notes"]] },
  { table: "extra_income", name: "Income and business costs", columns: [["Tracker", "side"], ["In or out", (r) => (r.category === "business_expense" ? "Out" : "In")], ["Name", "source"], ["Amount", (r) => Number(r.price)], ["Kind", "item_category"], ["Date", "due_date"], ["Every month", (r) => yes(r.recurring)], ["Notes", "notes"]] },
  { table: "entry_payments", name: "Ticked as paid", select: "*, monthly_bills(company_name), extra_income(source)", columns: [["Month", "month"], ["Name", (r) => (r.monthly_bills as Row | null)?.company_name ?? (r.extra_income as Row | null)?.source], ["Amount", (r) => Number(r.amount)]] },
  { table: "daily_notes", name: "Notes", columns: [["Date", "note_date"], ["Title", "title"], ["Note", "content"]] },
  { table: "planner_tasks", name: "Planner", columns: [["Day", "task_date"], ["Time", "task_time"], ["Task", "title"], ["Done", (r) => yes(r.completed)], ["Repeats every", "repeat"]] },
  { table: "goals", name: "Goals", columns: [["Goal", "title"], ["Done", (r) => yes(r.completed)]] },
  { table: "tax_income_entries", name: "Tax money earned", columns: [["Date", "entry_date"], ["Who paid", "source"], ["Amount", (r) => Number(r.amount)], ["Notes", "notes"]] },
  { table: "tax_expenses", name: "Tax money spent", columns: [["Date", "entry_date"], ["What it was", "description"], ["Kind", "category"], ["Amount", (r) => Number(r.amount)], ["Receipt note", "receipt_note"]] },
  { table: "tax_mileage_entries", name: "Miles", columns: [["Date", "entry_date"], ["Where and why", "purpose"], ["Miles", (r) => Number(r.miles)], ["Gas", (r) => Number(r.gas_amount)], ["Car or truck", "vehicle"]] },
  { table: "tax_reminders", name: "Tax reminders", columns: [["What", "title"], ["Amount", (r) => Number(r.amount)], ["Due", "due_date"], ["Paid", (r) => yes(r.paid)], ["Notes", "notes"]] },
  { table: "bank_transactions", name: "Bank", columns: [["Date", "txn_date"], ["Name", (r) => r.merchant_name ?? r.name], ["Amount", (r) => Number(r.amount)], ["For business", (r) => (r.is_write_off == null ? "Not sorted" : yes(r.is_write_off))]] },
];

/** One spreadsheet with everything typed into the Home Office. */
export default function ExportData() {
  const { userId } = useAccount();
  const save = useSave(async () => {
    const sheets: Sheet[] = [];
    for (const l of LISTS) {
      const rows = await fetchAll<Row>((a, b) => supabase.from(l.table as "clients").select(l.select ?? "*", { count: "exact" }).eq("owner_user_id", userId).order("id").range(a, b) as never);
      if (rows.length) sheets.push({ name: l.name, head: l.columns.map(([h]) => h), rows: rows.map((r) => l.columns.map(([, c]) => (typeof c === "string" ? r[c] : c(r)) as Cell)) });
    }
    if (!sheets.length) throw new Error("There is nothing saved yet.");
    await deliverFile(await makeSpreadsheet(sheets), `My Home Office ${todayISO()}.xlsx`);
  });
  return (
    <Panel title="Keep a copy of everything" description="One file with all your clients, invoices, bills, notes, tasks and tax records. It opens in Excel. Photos and files you added are not in it.">
      <Button variant="ink" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Getting it ready…" : "Download all my information"}</Button>
    </Panel>
  );
}
