import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Bills from "@/pages/home-office/Bills";
import { BudgetEntry, Side, todayISO } from "@/lib/home-office";

const mocks = vi.hoisted(() => ({ budget: null as any, from: vi.fn(), update: vi.fn(), sheet: vi.fn(), pdf: vi.fn(), deliver: vi.fn() }));
vi.mock("@/hooks/use-home-office", async (original) => ({
  ...await original<typeof import("@/hooks/use-home-office")>(),
  useAccount: () => ({ userId: "owner", displayName: "Owner", profile: { business_name: "Company" } }),
  useBudget: () => ({ data: mocks.budget, isPending: false, isError: false }),
}));
vi.mock("@/components/home-office/MonthlyGoal", () => ({ useLegacySettings: () => {} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/files", async (original) => ({
  ...await original<typeof import("@/lib/files")>(),
  deliverFile: mocks.deliver, makeSpreadsheet: mocks.sheet, removeFiles: vi.fn(),
}));
vi.mock("@/lib/pdf", () => ({ reportPdf: mocks.pdf }));

function open(side: Side) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><Bills side={side} /></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const due = `${todayISO().slice(0, 7)}-01`;
  const entries: BudgetEntry[] = (["personal", "business"] as Side[]).flatMap((side) => [true, false].map((income) => ({
    id: `${side}-${income}`, table: income || side === "business" ? "extra_income" : "monthly_bills",
    side, kind: income ? "income" : side === "business" ? "expense" : "bill", name: `${side} ${income ? "income" : "cost"}`,
    amount: income ? 500 : 100, category: "Other", notes: "Keep this note", due_date: due,
    recurring: true, ends_on: null, hidden: false, created_at: `${due}T12:00:00Z`,
  })));
  mocks.budget = { entries, bills: new Map(), incomeKind: new Map(entries.map((e) => [e.id, e.kind === "expense" ? "business_expense" : "extra"])),
    payments: entries.map((e) => ({ id: e.id, bill_id: e.table === "monthly_bills" ? e.id : null, income_id: e.table === "extra_income" ? e.id : null, month: due, amount: 1 })) };
  const query: any = { eq: () => query, select: () => query, single: async () => ({ data: { id: "saved" }, error: null }) };
  mocks.update.mockReturnValue(query);
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.sheet.mockResolvedValue(new Blob());
  mocks.pdf.mockResolvedValue(new Blob());
  mocks.deliver.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Bill Tracker without paid check-ins", () => {
  it.each(["personal", "business"] as Side[])("keeps %s amounts, due dates and Change controls without paid controls", async (side) => {
    open(side);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /I paid/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/left to pay|Paid to me|^Paid$/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Change ${side} income` })).toBeVisible();
    expect(screen.getByRole("button", { name: `Change ${side} cost` })).toBeVisible();
    expect(screen.getAllByText("$100.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Due /).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: `Change ${side} cost` }));
    const amount = screen.getByRole("spinbutton", { name: "How much?" });
    expect(amount).toHaveValue(100);
    fireEvent.change(amount, { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: "More choices" }));
    expect(screen.getByRole("checkbox", { name: "Don't count this in my totals" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Don't count this in my totals" }));
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ price: 150, hidden: true })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.from.mock.calls.map(([table]) => table)).toEqual([side === "personal" ? "monthly_bills" : "extra_income"]);
  });

  it.each(["personal", "business"] as Side[])("exports %s entered amounts and all other columns without a Paid column", async (side) => {
    open(side);
    fireEvent.click(screen.getByRole("button", { name: "Download for Excel" }));
    await waitFor(() => expect(mocks.sheet).toHaveBeenCalled());
    const sheet = mocks.sheet.mock.calls[0][0][0];
    expect(sheet.head).toEqual(["Month", "Date", "In or out", "Name", "Kind", "Amount"]);
    expect(sheet.rows.every((r: any[]) => r.length === 6 && [100, 500].includes(r[5]))).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Download to print (PDF)" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Download to print (PDF)" }));
    await waitFor(() => expect(mocks.pdf).toHaveBeenCalled());
    const table = mocks.pdf.mock.calls[0][0].tables[1];
    expect(table.head).toEqual(["Date", "In or out", "Name", "Kind", "Amount"]);
    expect(table.rows.every((r: any[]) => r.length === 5 && ["$100.00", "$500.00"].includes(r[4]))).toBe(true);
  });
});
