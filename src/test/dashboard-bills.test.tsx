import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Dashboard from "@/pages/HomeOffice";

const mocks = vi.hoisted(() => ({ toggle: vi.fn() }));
vi.mock("@/lib/home-office", async (original) => ({
  ...await original<typeof import("@/lib/home-office")>(), todayISO: () => "2027-01-15",
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: queryKey.includes("left-over") ? 0 : [], isPending: false, isError: false }),
}));
vi.mock("@/hooks/use-home-office", () => {
  const empty = () => ({ data: [], isPending: false, isError: false });
  const entry = (id: string, side: string, due_date: string, amount: number) => ({
    id, side, due_date, amount, name: id, kind: side === "business" ? "expense" : "bill", table: "monthly_bills",
    category: "Other", hidden: false, recurring: false, ends_on: null, created_at: "2027-01-01T12:00:00Z",
  });
  return {
    must: vi.fn(), useAccount: () => ({ userId: "owner", displayName: "Owner" }),
    useInvoices: empty, useEstimates: empty, useUnreadMessages: empty,
    useBudget: () => ({ data: { entries: [entry("Office rent", "business", "2027-01-10", 200), entry("Phone bill", "personal", "2027-01-17", 50)], payments: [] }, isPending: false, isError: false }),
    useTasks: () => ({ data: [{ id: "task", title: "Call the client", completed: false }], isPending: false, isError: false }),
  };
});
vi.mock("@/components/home-office/MonthlyGoal", () => ({ default: () => null }));
vi.mock("@/pages/home-office/Planner", () => ({
  shownDone: (task: { completed: boolean }) => task.completed, taskTime: (time: string) => time,
  useToggleTask: () => ({ mutate: mocks.toggle, isPending: false }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("shows bill details without paid controls and leaves the planner Done checkbox working", () => {
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  const box = screen.getByRole("heading", { name: "Bills to pay soon" }).closest("section")!;
  const bills = within(box);
  expect(bills.getByText("Office rent")).toBeVisible();
  expect(bills.getByText("Late, was due Jan 10 · Business")).toBeVisible();
  expect(bills.getByText("$200.00")).toBeVisible();
  expect(bills.getByText("Phone bill")).toBeVisible();
  expect(bills.getByText("Due Jan 17 · Personal")).toBeVisible();
  expect(bills.getByText("$50.00")).toBeVisible();
  expect(bills.queryByRole("button")).not.toBeInTheDocument();
  expect(bills.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(bills.getByRole("link", { name: "See my bills" })).toHaveAttribute("href", "/home-office/bills");
  fireEvent.click(screen.getByRole("checkbox", { name: "Done: Call the client" }));
  expect(mocks.toggle).toHaveBeenCalledWith({ id: "task", completed: true });
});