import { afterEach, describe, expect, it, vi } from "vitest";
import {
  amountInMonth, yearRows, BudgetEntry, depositDue, dueSoon, invoiceBalance, invoiceStatus, invoiceTotals, nextRepeat, paidBusinessExpenses, kindOf, monthSummary, parseDate, paymentFor, processingFee, appliesToMonth, dueInMonth, todayISO, toISODate,
} from "@/lib/home-office";

const entry = (over: Partial<BudgetEntry>): BudgetEntry => ({
  id: "a", table: "monthly_bills", side: "personal", kind: "bill", name: "Rent", amount: 100, category: "Other", notes: null, due_date: "2026-01-31",
  recurring: true, ends_on: null, hidden: false, created_at: "2026-01-10T12:00:00Z", ...over,
});

afterEach(() => vi.useRealTimers());

describe("Home Office rules", () => {
  it("adds up line items, then takes off the discount, then adds tax", () => {
    const items = [{ description: "Design", quantity: 3, unit_price: 19.99 }, { description: "Hosting", quantity: 1.5, unit_price: 10 }];
    expect(invoiceTotals(items, 4.97, 6)).toEqual({ subtotal: 74.97, discount: 4.97, tax: 4.2, total: 74.2 });
  });

  it("never lets a discount push a total below zero", () => {
    expect(invoiceTotals([{ description: "x", quantity: 1, unit_price: 50 }], 80, 10).total).toBe(0);
  });

  it("marks a sent invoice overdue only after its due date", () => {
    const inv = { service: "Site", price: 500, status: "sent", due_date: "2026-12-30" };
    expect(invoiceStatus(inv, "2026-12-30")).toBe("sent");
    expect(invoiceStatus(inv, "2026-12-31")).toBe("overdue");
    expect(invoiceStatus({ ...inv, status: "paid" }, "2026-12-31")).toBe("paid");
    expect(invoiceStatus({ ...inv, status: "draft" }, "2026-12-31")).toBe("draft");
  });

  it("counts only what is still owed as outstanding", () => {
    const inv = { service: "Site", price: 500, status: "sent", deposit_required: true, deposit_amount: 200, deposit_paid: true };
    expect(invoiceBalance(inv)).toBe(300);
    expect(invoiceBalance({ ...inv, status: "draft" })).toBe(0);
    expect(invoiceBalance({ ...inv, status: "paid" })).toBe(0);
  });

  it("charges the 2.9% + $1.30 card fee", () => {
    expect(processingFee(500)).toBe(15.8);
  });

  it("subtracts bills and business expenses from income and leaves hidden entries out", () => {
    const entries = [
      entry({ id: "i", table: "extra_income", kind: "income", amount: 6350 }),
      entry({ id: "b", amount: 4650 }),
      entry({ id: "e", kind: "expense", amount: 200 }),
      entry({ id: "h", amount: 999, hidden: true }),
    ];
    const paid = [{ id: "p", bill_id: "b", income_id: null, month: "2026-03-01", amount: 4600 }];
    expect(monthSummary(entries, paid, "2026-03")).toMatchObject({ income: 6350, spending: 4850, balance: 1500 });
    expect(monthSummary(entries, paid, "2026-04")).toMatchObject({ spending: 4850, balance: 1500 });
  });

  it.each(["income", "bill", "expense"] as const)("uses the entered %s amount in every month and year, not stored payments", (kind) => {
    const item = entry({ kind, amount: 123.45 });
    const payments = [{ id: "old", bill_id: item.id, income_id: null, month: "2026-03-01", amount: 9 }];
    expect(amountInMonth(item, payments, "2026-03")).toBe(123.45);
    expect(amountInMonth(item, [], "2026-04")).toBe(123.45);
    expect(yearRows([item], payments, "2026", "2026-03-31").map((r) => r.amount)).toEqual([123.45, 123.45, 123.45]);
    const changed = { ...item, amount: 200 };
    expect(amountInMonth(changed, payments, "2026-03")).toBe(200);
  });

  it("files money out as a bill at home and as an expense in the business", () => {
    expect([kindOf(false, "personal"), kindOf(false, "business"), kindOf(true, "personal"), kindOf(true, "business")]).toEqual(["bill", "expense", "income", "income"]);
    // A bill moved to the business side keeps the payments saved against it.
    const moved = entry({ side: "business", kind: "expense" });
    expect(paymentFor(moved, [{ id: "p", bill_id: "a", income_id: null, month: "2026-03-01", amount: 90 }], "2026-03")?.amount).toBe(90);
  });

  it("shows repeating entries from their first month to their last, and one-off entries once", () => {
    const repeating = entry({ ends_on: "2026-03-31" });
    expect(["2025-12", "2026-01", "2026-03", "2026-04"].map((m) => appliesToMonth(repeating, m))).toEqual([false, true, true, false]);
    expect(dueInMonth(repeating, "2026-02")).toBe("2026-02-28");
    expect(appliesToMonth(entry({ recurring: false }), "2026-02")).toBe(false);
  });

  it("keeps calendar dates on the local day", () => {
    expect(toISODate(parseDate("2026-12-30"))).toBe("2026-12-30");
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 22, 30));
    expect(todayISO()).toBe("2026-12-30");
  });
});

describe("part payments, repeats and what is due", () => {
  const inv = { service: "Roof", price: 100, status: "sent", due_date: "2026-12-20" };
  it("takes deposits and part payments off what is owed, and stops asking for a deposit once money has come in", () => {
    expect(invoiceBalance({ ...inv, deposit_required: true, deposit_amount: 20, deposit_paid: true, amount_paid: 30.5 })).toBe(49.5);
    expect(depositDue({ ...inv, deposit_required: true, deposit_amount: 20 })).toBe(20);
    expect(depositDue({ ...inv, deposit_required: true, deposit_amount: 20, amount_paid: 5 })).toBe(0);
  });
  it("calls a part paid invoice part paid until its day passes, then late", () => {
    expect(invoiceStatus({ ...inv, amount_paid: 10 }, "2026-12-20")).toBe("part");
    expect(invoiceStatus({ ...inv, amount_paid: 10 }, "2026-12-21")).toBe("overdue");
  });
  it("repeats on the same day each month, or the last day of a short one", () => {
    expect(nextRepeat({ issue_date: "2026-01-31" })).toBe("2026-02-28");
    expect(nextRepeat({ issue_date: "2026-02-28", repeat_day: 31 })).toBe("2026-03-31");
  });

  const bill = (o: Partial<BudgetEntry>): BudgetEntry => ({ id: "b", table: "monthly_bills", side: "personal", kind: "bill", name: "Rent", amount: 10, category: "Housing", notes: null, due_date: "2026-01-02", recurring: true, ends_on: null, hidden: false, created_at: "2026-01-01T12:00:00Z", ...o });
  it("lists due dates across the end of a year regardless of stored payments", () => {
    const paid = [{ id: "p", bill_id: "b", income_id: null, month: "2026-12-01", amount: 10 }];
    expect(dueSoon([bill({}), bill({ id: "c", name: "Phone", due_date: "2026-01-20" })], paid, "2026-12-30").map((x) => [x.entry.name, x.due])).toEqual([["Rent", "2026-12-02"], ["Phone", "2026-12-20"], ["Rent", "2027-01-02"]]);
  });
  it("copies only business expenses ticked as paid that year to Taxes, each with its own key", () => {
    const cost = bill({ id: "x", table: "extra_income", side: "business", kind: "expense", name: "Ads", category: "Marketing", due_date: "2026-11-05" });
    const pay = (month: string) => ({ id: month, bill_id: null, income_id: "x", month: `${month}-01`, amount: 25 });
    expect(paidBusinessExpenses([cost, bill({})], [pay("2026-12"), pay("2027-01")], "2026")).toEqual([{ entry_date: "2026-12-05", category: "Marketing", description: "Ads", amount: 10, source_key: "x:2026-12" }]);
  });
});
