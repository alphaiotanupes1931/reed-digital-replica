/** Pure rules for the Home Office: money, dates, invoices and the monthly budget. */

// ── Dates ────────────────────────────────────────────────────────────────
// Calendar dates are always the user's local day. `toISOString()` gives the UTC
// day, which is already tomorrow during a US evening.
const pad = (n: number) => String(n).padStart(2, "0");
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISODate(new Date());
/** Reads "YYYY-MM-DD" as a local day; timestamps keep their exact time. */
export const parseDate = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
};
export const addDays = (iso: string, n: number) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return toISODate(new Date(y, m - 1 + n, 1)).slice(0, 7);
};
export const formatDate = (v?: string | null, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  v ? parseDate(v).toLocaleDateString("en-US", opts) : "—";
export const formatMonth = (month: string) => formatDate(`${month}-01`, { month: "long", year: "numeric" });
export const daysInMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};

// ── Money ────────────────────────────────────────────────────────────────
export const round2 = (n: number) => Math.round(Number((n * 100).toFixed(4))) / 100;
export const formatMoney = (n: number | string | null | undefined) =>
  Number(n || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const sumMoney = (values: number[]) => round2(values.reduce((s, v) => s + v, 0));

/** Card processing fee added at checkout: 2.9% + $1.30. */
export const processingFee = (amount: number) => round2(amount * 0.029 + 1.3);

// ── Invoices ─────────────────────────────────────────────────────────────
export interface LineItem { description: string; quantity: number; unit_price: number }

export const lineTotal = (i: Pick<LineItem, "quantity" | "unit_price">) =>
  round2(Number(i.quantity || 0) * Number(i.unit_price || 0));

export function invoiceTotals(items: LineItem[], discount = 0, taxRate = 0) {
  const subtotal = sumMoney(items.map(lineTotal));
  const appliedDiscount = Math.min(Math.max(round2(discount || 0), 0), subtotal);
  const tax = round2(((subtotal - appliedDiscount) * Math.max(taxRate || 0, 0)) / 100);
  return { subtotal, discount: appliedDiscount, tax, total: round2(subtotal - appliedDiscount + tax) };
}

export interface InvoiceLike {
  service: string;
  price: number;
  status: string;
  due_date?: string | null;
  line_items?: unknown;
  discount?: number | null;
  tax_rate?: number | null;
  payment_plan?: string | null;
  plan_monthly_amount?: number | null;
  deposit_required?: boolean | null;
  deposit_amount?: number | null;
  deposit_paid?: boolean | null;
  deactivated?: boolean | null;
}

/** What one bill of this invoice comes to: the monthly charge on a monthly plan, otherwise the total. */
export const billedAmount = (inv: InvoiceLike) =>
  Number((inv.payment_plan === "monthly" && inv.plan_monthly_amount) || inv.price || 0);

/** Line items, with invoices made before itemising shown as a single line. */
export const itemsOf = (inv: InvoiceLike): LineItem[] =>
  Array.isArray(inv.line_items) && inv.line_items.length > 0
    ? (inv.line_items as LineItem[]).map((i) => ({
        description: String(i.description ?? ""), quantity: Number(i.quantity || 0), unit_price: Number(i.unit_price || 0),
      }))
    : [{ description: inv.service, quantity: 1, unit_price: billedAmount(inv) }];

export type InvoiceStatus = "draft" | "sent" | "overdue" | "paid" | "archived";
export function invoiceStatus(inv: InvoiceLike, today = todayISO()): InvoiceStatus {
  if (inv.status === "paid") return "paid";
  if (inv.deactivated) return "archived";
  if (inv.status === "draft") return "draft";
  return inv.due_date && inv.due_date < today ? "overdue" : "sent";
}

/** What the client still owes; drafts, archived and paid invoices owe nothing. */
export function invoiceBalance(inv: InvoiceLike) {
  if (inv.status === "paid" || inv.status === "draft" || inv.deactivated) return 0;
  const deposit = inv.deposit_required && inv.deposit_paid ? Number(inv.deposit_amount || 0) : 0;
  return Math.max(round2(billedAmount(inv) - deposit), 0);
}

// ── Monthly budget ───────────────────────────────────────────────────────
export type Side = "personal" | "business";
export type EntryKind = "income" | "bill" | "expense";
export interface BudgetEntry {
  id: string;
  table: "monthly_bills" | "extra_income";
  side: Side;
  kind: EntryKind;
  name: string;
  amount: number;
  category: string;
  notes: string | null;
  due_date: string | null;
  recurring: boolean;
  ends_on: string | null;
  hidden: boolean;
  created_at: string;
}
export interface EntryPayment { id: string; bill_id: string | null; income_id: string | null; month: string; amount: number }

/** Money out is a bill on the personal side and a business expense on the business side. */
export const kindOf = (moneyIn: boolean, side: Side): EntryKind => (moneyIn ? "income" : side === "business" ? "expense" : "bill");

const startMonth = (e: BudgetEntry) => (e.due_date ?? toISODate(new Date(e.created_at))).slice(0, 7);

export function appliesToMonth(e: BudgetEntry, month: string) {
  const start = startMonth(e);
  if (!e.recurring) return start === month;
  return month >= start && (!e.ends_on || month <= e.ends_on.slice(0, 7));
}

/** The due day inside a given month; the 31st falls on the last day of shorter months. */
export function dueInMonth(e: BudgetEntry, month: string) {
  if (!e.due_date) return null;
  return `${month}-${pad(Math.min(Number(e.due_date.slice(8, 10)), daysInMonth(month)))}`;
}

export const paymentFor = (e: BudgetEntry, payments: EntryPayment[], month: string) =>
  payments.find((p) => p.month.slice(0, 7) === month && (e.table === "monthly_bills" ? p.bill_id : p.income_id) === e.id);

/** A settled month keeps the amount that was paid, even if the entry changes later. */
export const amountInMonth = (e: BudgetEntry, payments: EntryPayment[], month: string) =>
  Number(paymentFor(e, payments, month)?.amount ?? e.amount);

export function monthSummary(entries: BudgetEntry[], payments: EntryPayment[], month: string) {
  const active = entries.filter((e) => !e.hidden && appliesToMonth(e, month));
  const total = (test: (e: BudgetEntry) => boolean) =>
    sumMoney(active.filter(test).map((e) => amountInMonth(e, payments, month)));
  const settled = (e: BudgetEntry) => !!paymentFor(e, payments, month);
  const income = total((e) => e.kind === "income");
  const bills = total((e) => e.kind === "bill");
  const expenses = total((e) => e.kind === "expense");
  return {
    income, bills, expenses,
    spending: round2(bills + expenses),
    balance: round2(income - bills - expenses),
    toPay: total((e) => e.kind !== "income" && !settled(e)),
  };
}

// ── Errors ───────────────────────────────────────────────────────────────
export function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string } | null;
  const msg = err?.message ?? "";
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return "You appear to be offline. Check your connection and try again.";
  if (/jwt|not authenticated|auth session missing/i.test(msg)) return "Your session has ended. Sign in again to continue.";
  if (err?.code === "23505" && /clients_owner_email/.test(msg)) return "You already have a client with that email address.";
  if (err?.code === "42501") return "You don't have access to change this record.";
  if (/non-2xx/i.test(msg)) return "That didn't go through. Please try again in a moment.";
  return msg || "Something went wrong. Please try again.";
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
