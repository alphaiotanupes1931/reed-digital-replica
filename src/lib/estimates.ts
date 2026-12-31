import type { EstimateState } from "@/components/home-office/ui";
import type { DocumentInvoice } from "@/lib/printReceipt";
import { todayISO } from "@/lib/home-office";

export interface EstimateLike {
  id: string; estimate_number: string | null; service: string; line_items: unknown; discount: number; tax_rate: number; price: number;
  issue_date: string; valid_until: string; message: string | null; status: string; invoice_id?: string | null;
}
export const estimateState = (e: Pick<EstimateLike, "status" | "valid_until" | "invoice_id">, today = todayISO()): EstimateState =>
  e.invoice_id ? "invoiced" : e.status === "sent" && e.valid_until < today ? "expired" : (e.status as EstimateState);

/** The same paper as an invoice, with nothing to pay on it. */
export const estimateDocument = (e: EstimateLike): DocumentInvoice => ({
  id: e.id, invoice_number: e.estimate_number, service: e.service, line_items: e.line_items, discount: e.discount, tax_rate: e.tax_rate,
  price: e.price, issue_date: e.issue_date, due_date: e.valid_until, message: e.message, status: "sent",
});
