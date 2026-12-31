import { formatDate, formatMoney, formatMonth, round2, sumMoney, todayISO, totalsBy } from "@/lib/home-office";
import type { Sheet } from "@/lib/files";
import type { Report } from "@/lib/pdf";

/** IRS standard business mileage rates, dollars per mile. */
const MILEAGE_RATE: Record<string, number> = { "2024": 0.67, "2025": 0.7, "2026": 0.725 };
export const mileageRate = (year: string) => MILEAGE_RATE[year] ?? 0.725;

export interface TaxRecords {
  income: { entry_date: string; source: string; amount: number; notes?: string | null; invoice_id?: string | null; date_precision?: string | null }[];
  expenses: { entry_date: string; category: string; description: string; amount: number; receipt_note?: string | null }[];
  mileage: { entry_date: string; purpose: string; miles: number; gas_amount: number; vehicle?: string | null }[];
}

export function yearOf(r: TaxRecords, year: string) {
  const pick = <T extends { entry_date: string }>(rows: T[]) => rows.filter((x) => x.entry_date.startsWith(year)).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const [income, expenses, mileage] = [pick(r.income), pick(r.expenses), pick(r.mileage)];
  const miles = round2(mileage.reduce((s, m) => s + Number(m.miles), 0));
  const [earned, spent] = [sumMoney(income.map((i) => Number(i.amount))), sumMoney(expenses.map((e) => Number(e.amount)))];
  return { income, expenses, mileage, miles, earned, spent, byKind: totalsBy(expenses, (e) => e.category, (e) => Number(e.amount)), forMiles: round2(miles * mileageRate(year)), profit: round2(earned - spent) };
}

const incomeDate = (r: TaxRecords["income"][number]) => (r.date_precision === "month" ? formatMonth(r.entry_date.slice(0, 7)) : formatDate(r.entry_date));

/** The whole tax year on paper, for an accountant. */
export function yearReport(records: TaxRecords, year: string, name: string): Report {
  const y = yearOf(records, year);
  return {
    title: `${year} tax records`, subtitle: `${name}. Made on ${formatDate(todayISO(), { month: "long", day: "numeric", year: "numeric" })}.`,
    facts: [
      ["Money earned", formatMoney(y.earned)], ["Money spent on the business", formatMoney(y.spent)], ["Earned minus spent", formatMoney(y.profit)],
      ["Miles driven for work", `${y.miles.toLocaleString("en-US")} miles`], [`Those miles at ${Number((mileageRate(year) * 100).toFixed(1))} cents each`, formatMoney(y.forMiles)],
    ],
    tables: [
      { title: "Money spent, by kind", head: ["Kind", "Amount"], rows: y.byKind.map((k) => [k.label, formatMoney(k.total)]), empty: "Nothing saved for this year." },
      { title: "Money earned", head: ["Date", "Who paid", "Amount"], rows: y.income.map((r) => [incomeDate(r), r.source, formatMoney(r.amount)]), empty: "Nothing saved for this year." },
      { title: "Money spent", head: ["Date", "What it was", "Kind", "Amount"], rows: y.expenses.map((r) => [formatDate(r.entry_date), r.description, r.category, formatMoney(r.amount)]), empty: "Nothing saved for this year." },
      { title: "Miles driven", head: ["Date", "Where and why", "Car or truck", "Miles"], rows: y.mileage.map((r) => [formatDate(r.entry_date), r.purpose, r.vehicle ?? "", String(Number(r.miles))]), empty: "Nothing saved for this year." },
    ],
    note: "These are the records as they were typed in. Your accountant decides what counts on your tax return. The money for miles is shown on its own and is not taken off above.",
  };
}

export function yearSheets(records: TaxRecords, year: string): Sheet[] {
  const y = yearOf(records, year);
  return [
    { name: "Totals", head: [year, "Amount"], rows: [["Money earned", y.earned], ["Money spent", y.spent], ["Earned minus spent", y.profit], ["Miles driven", y.miles], ["Those miles in dollars", y.forMiles], ...y.byKind.map((k) => [`Spent on: ${k.label}`, k.total])] },
    { name: "Money earned", head: ["Date", "Who paid", "Amount", "Notes"], rows: y.income.map((r) => [r.entry_date, r.source, Number(r.amount), r.notes]) },
    { name: "Money spent", head: ["Date", "What it was", "Kind", "Amount", "Receipt note"], rows: y.expenses.map((r) => [r.entry_date, r.description, r.category, Number(r.amount), r.receipt_note]) },
    { name: "Miles driven", head: ["Date", "Where and why", "Miles", "Gas", "Car or truck"], rows: y.mileage.map((r) => [r.entry_date, r.purpose, Number(r.miles), Number(r.gas_amount), r.vehicle]) },
  ];
}
