import { createContext, useContext } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { BudgetEntry, EntryPayment, friendlyError, kindOf, paymentFor, Side } from "@/lib/home-office";

export type Client = Tables<"clients">;
export type Invoice = Tables<"invoices"> & { clients: Pick<Client, "company_name" | "owner_name" | "email" | "address" | "removed_at"> | null };
export type Bill = Tables<"monthly_bills">;
export type Note = Tables<"daily_notes">;
export type Task = Tables<"planner_tasks">;
export type Estimate = Tables<"estimates"> & { clients: Pick<Client, "company_name" | "owner_name" | "email" | "address" | "removed_at"> | null };

/** Never includes the stored payment keys or recovery answers: those stay out of the page. */
const PROFILE_FIELDS =
  "user_id, full_name, business_name, business_id, business_email, business_phone, business_address, logo_url, phone, zelle_handle, cashapp_handle, payment_methods, monthly_income_goal, security_question_1, security_question_2, account_type, accountant_id, onboarded, subscribed, recovery_setup_complete, linked_accountant_id, last_accountant_notified_at, stripe_income_choice, tax_season_notified_year";
export type Profile = Pick<
  Tables<"profiles">,
  | "user_id" | "full_name" | "business_name" | "business_id" | "business_email" | "business_phone" | "business_address" | "logo_url"
  | "phone" | "zelle_handle" | "cashapp_handle" | "payment_methods" | "monthly_income_goal" | "security_question_1" | "security_question_2"
  | "account_type" | "accountant_id" | "onboarded" | "subscribed" | "recovery_setup_complete" | "linked_accountant_id"
  | "last_accountant_notified_at" | "stripe_income_choice" | "tax_season_notified_year"
>;

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select(PROFILE_FIELDS).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data as unknown as Profile | null;
}

export interface Account { userId: string; email: string; profile: Profile | null; displayName: string; isAccountant: boolean; signOut: () => Promise<void> }
export const AccountContext = createContext<Account | null>(null);
export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside the Home Office");
  return ctx;
}

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>;
/** Reads every matching row; each response is capped, so continue from the rows actually received. */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data?.length || rows.length >= (count ?? 0)) return rows;
  }
}

export function useInvoices() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "invoices"],
    queryFn: () =>
      fetchAll<Invoice>((from, to) =>
        supabase.from("invoices").select("*, clients(company_name, owner_name, email, address, removed_at)", { count: "exact" })
          .eq("owner_user_id", userId).order("created_at", { ascending: false }).order("id").range(from, to) as unknown as Page<Invoice>),
  });
}

export function useEstimates() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "estimates"],
    queryFn: () =>
      fetchAll<Estimate>((from, to) =>
        supabase.from("estimates").select("*, clients(company_name, owner_name, email, address, removed_at)", { count: "exact" })
          .eq("owner_user_id", userId).order("created_at", { ascending: false }).order("id").range(from, to) as unknown as Page<Estimate>),
  });
}

/** Client messages nobody has read yet, by client. */
export function useUnreadMessages() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "unread"],
    queryFn: async () => (await must(supabase.from("client_messages").select("client_id").eq("owner_user_id", userId).eq("author", "client").is("read_at", null).limit(500))) ?? [],
  });
}

export function useClients() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "clients"],
    queryFn: () =>
      fetchAll<Client>((from, to) =>
        supabase.from("clients").select("*", { count: "exact" })
          .eq("owner_user_id", userId).is("removed_at", null).order("company_name").order("id").range(from, to)),
  });
}

const sideOf = (row: { side: string | null }): Side => (row.side === "business" ? "business" : "personal");
export interface Budget { entries: BudgetEntry[]; bills: Map<string, Bill>; payments: EntryPayment[]; incomeKind: Map<string, string> }
export function useBudget() {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "budget"],
    queryFn: async (): Promise<Budget> => {
      const [bills, income, payments] = await Promise.all([
        fetchAll<Bill>((a, b) => supabase.from("monthly_bills").select("*", { count: "exact" }).eq("owner_user_id", userId).order("created_at").order("id").range(a, b)),
        fetchAll<Tables<"extra_income">>((a, b) => supabase.from("extra_income").select("*", { count: "exact" }).eq("owner_user_id", userId).order("created_at").order("id").range(a, b)),
        fetchAll<EntryPayment>((a, b) => supabase.from("entry_payments").select("id, bill_id, income_id, month, amount", { count: "exact" }).eq("owner_user_id", userId).order("id").range(a, b)),
      ]);
      const entries: BudgetEntry[] = [
        ...income.map((i) => ({
          id: i.id, table: "extra_income" as const, side: sideOf(i), kind: kindOf(i.category !== "business_expense", sideOf(i)), name: i.source, amount: Number(i.price),
          category: i.item_category, notes: i.notes, due_date: i.due_date, recurring: i.recurring, ends_on: i.ends_on, hidden: i.hidden, receipt_path: i.receipt_path, receipt_name: i.receipt_name, created_at: i.created_at,
        })),
        ...bills.map((b) => ({
          id: b.id, table: "monthly_bills" as const, side: sideOf(b), kind: kindOf(false, sideOf(b)), name: b.company_name, amount: Number(b.price), category: b.category, notes: b.notes,
          due_date: b.due_date, recurring: b.recurring, ends_on: b.ends_on, hidden: b.hidden, receipt_path: b.receipt_path, receipt_name: b.receipt_name, created_at: b.created_at,
        })),
      ];
      return {
        entries, payments, bills: new Map(bills.map((b) => [b.id, b])),
        incomeKind: new Map(income.map((i) => [i.id, i.category])),
      };
    },
  });
}

/** Ticks a bill or income as paid for one month, or takes the tick off. */
export function useSettle() {
  const { userId } = useAccount();
  const budget = useBudget();
  return useSave(async ({ entry, month, paid }: { entry: BudgetEntry; month: string; paid: boolean }) => {
    const existing = paymentFor(entry, budget.data?.payments ?? [], month);
    if (!paid && existing) await must(supabase.from("entry_payments").delete().eq("id", existing.id).eq("owner_user_id", userId).select("id").single());
    if (paid && !existing) {
      await must(supabase.from("entry_payments").insert({ owner_user_id: userId, month: `${month}-01`, amount: entry.amount, ...(entry.table === "monthly_bills" ? { bill_id: entry.id } : { income_id: entry.id }) }));
    }
  });
}

export function useTasks(from: string, to: string) {
  const { userId } = useAccount();
  return useQuery({
    queryKey: ["ho", userId, "tasks", from, to],
    queryFn: () =>
      fetchAll<Task>((a, b) =>
        supabase.from("planner_tasks").select("*", { count: "exact" }).eq("owner_user_id", userId)
          .gte("task_date", from).lte("task_date", to)
          .order("task_time", { nullsFirst: false }).order("created_at").order("id").range(a, b)),
  });
}

/** A write that refreshes the Home Office afterwards and explains itself when it fails. */
export function useSave<V = void, R = unknown>(fn: (v: V) => Promise<R>, options: { success?: string | ((v: V) => string); onSuccess?: (r: R, v: V) => void; quiet?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      if (options.success) toast.success(typeof options.success === "function" ? options.success(v) : options.success);
      options.onSuccess?.(r, v);
    },
    onError: (e) => { if (!options.quiet) toast.error(friendlyError(e)); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["ho"] }),
  });
}

export type EmailKind = "invoice" | "reminder" | "receipt" | "estimate" | "page" | "message";
const EMAILED: Record<EmailKind, string> = {
  invoice: "Invoice emailed to your client", reminder: "Reminder sent", receipt: "Receipt emailed to your client", estimate: "Estimate emailed to your client", page: "We emailed them their page", message: "Message sent",
};
/** Emails a client about one saved thing. The server writes the email from what is saved. */
export const useSendEmail = () =>
  useSave(({ kind, id }: { kind: EmailKind; id: string }) => callFunction("invoice-admin", { action: "send_email", kind, id }), { success: (v) => EMAILED[v.kind] });

/** Supabase returns failures instead of throwing them; writes must not pass silently. */
export async function must<T>(q: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function callFunction<T = Record<string, unknown>>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const detail = await ctx?.clone?.().json().catch(() => null);
    throw new Error(detail?.error || error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
