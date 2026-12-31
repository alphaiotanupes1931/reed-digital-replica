import { describe, expect, it } from "vitest";
import { documentParts } from "@/lib/printReceipt";
import { estimateDocument, estimateState } from "@/lib/estimates";
import { yearOf } from "@/lib/taxes";

const invoice = { id: "1", invoice_number: "INV-0001", service: "Roof", price: 100, status: "sent", due_date: "2026-12-30", line_items: [{ description: "Roof", quantity: 1, unit_price: 100 }] };

describe("invoice, receipt and estimate papers", () => {
  it("shows what is already paid and what is left", () => {
    const d = documentParts({ invoice: { ...invoice, amount_paid: 40 }, business: { name: "Ellis Studio" } }, "invoice");
    expect(d.totals).toContainEqual(["Already paid", "−$40.00"]);
    expect(d.final).toEqual(["Amount due", "$60.00"]);
  });
  it("never asks for payment on an estimate", () => {
    const e = { ...invoice, estimate_number: "EST-0001", discount: 0, tax_rate: 0, issue_date: "2026-12-01", valid_until: "2026-12-31", message: null, status: "sent" };
    expect(JSON.stringify(Object.values(documentParts({ invoice: estimateDocument(e), business: { name: "Ellis Studio" } }, "estimate")))).not.toMatch(/due|pay by|invoice/i);
    expect(estimateState(e, "2026-12-31")).toBe("sent");
    expect(estimateState(e, "2027-01-01")).toBe("expired");
  });
});

it("adds up one tax year only, by kind", () => {
  const y = yearOf({
    income: [{ entry_date: "2026-03-01", source: "A", amount: 500 }, { entry_date: "2025-12-31", source: "B", amount: 9 }],
    expenses: [{ entry_date: "2026-01-01", category: "Travel", description: "x", amount: 20 }, { entry_date: "2026-02-01", category: "Travel", description: "y", amount: 5.5 }],
    mileage: [{ entry_date: "2026-01-01", purpose: "x", miles: 100, gas_amount: 0 }],
  }, "2026");
  expect([y.earned, y.spent, y.profit, y.forMiles, y.byKind]).toEqual([500, 25.5, 474.5, 72.5, [{ label: "Travel", total: 25.5 }]]);
});
